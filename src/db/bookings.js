const pool = require('./pool');
const audit = require('./audit');
const { withTransaction } = require('./tx');

function dbOf(client) {
  return client || pool;
}

function mapBooking(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    userId: row.user_id,
    roomId: row.room_id,
    roomNumber: row.room_number,
    roomType: row.room_type,
    capacity: row.capacity,
    checkIn: row.check_in,
    checkOut: row.check_out,
    guests: row.guests,
    totalPrice: row.total_price,
    status: row.status,
    createdAt: row.created_at,
    guest: {
      id: row.user_id,
      name: row.guest_name,
      email: row.guest_email,
    },
    payment: row.payment_status ? {
      amount: row.payment_amount,
      method: row.payment_method,
      status: row.payment_status,
      paidAt: row.paid_at,
    } : null,
    review: row.review_id ? {
      id: row.review_id,
      rating: row.review_rating,
      comment: row.review_comment,
    } : null,
  };
}

const BOOKING_SELECT = `
  SELECT b.id, b.user_id, b.room_id, b.check_in, b.check_out, b.guests,
         b.total_price, b.status, b.created_at,
         r.room_number, rt.name AS room_type, rt.capacity,
         u.name AS guest_name, u.email AS guest_email,
         p.amount AS payment_amount, p.method AS payment_method,
         p.status AS payment_status, p.paid_at,
         rv.id AS review_id, rv.rating AS review_rating, rv.comment AS review_comment
  FROM bookings b
  JOIN rooms r ON r.id = b.room_id
  JOIN room_types rt ON rt.id = r.room_type_id
  JOIN users u ON u.id = b.user_id
  LEFT JOIN payments p ON p.booking_id = b.id
  LEFT JOIN reviews rv ON rv.booking_id = b.id
`;

async function findById(id, client) {
  const result = await dbOf(client).query(`${BOOKING_SELECT} WHERE b.id = $1`, [id]);
  return mapBooking(result.rows[0]);
}

async function list({ userId, status, date, guest }) {
  const params = [];
  const where = [];
  const add = (value) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (userId != null) {
    where.push(`b.user_id = ${add(userId)}`);
  }
  if (status) {
    where.push(`b.status = ${add(status)}`);
  }
  if (date) {
    const day = add(date);
    where.push(`b.check_in <= ${day}::date AND b.check_out > ${day}::date`);
  }
  if (guest) {
    const term = add(`%${guest.replace(/[\\%_]/g, '\\$&')}%`);
    where.push(`(u.name ILIKE ${term} ESCAPE '\\' OR u.email ILIKE ${term} ESCAPE '\\')`);
  }

  const sql = `
    ${BOOKING_SELECT}
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
    ORDER BY b.check_in, b.id
  `;
  const result = await pool.query(sql, params);
  return result.rows.map(mapBooking);
}

async function create(client, { userId, roomId, checkIn, checkOut, guests }) {
  const result = await client.query(
    `INSERT INTO bookings (user_id, room_id, check_in, check_out, guests, total_price, status)
     SELECT $1, r.id, $2::date, $3::date, $4, ($3::date - $2::date) * rt.base_price, 'pending'
     FROM rooms r
     JOIN room_types rt ON rt.id = r.room_type_id
     WHERE r.id = $5
       AND r.status = 'available'
       AND rt.capacity >= $4
     RETURNING id`,
    [userId, checkIn, checkOut, guests, roomId]
  );
  return result.rows[0] || null;
}

async function update(client, id, { checkIn, checkOut, guests, status, reprice }) {
  const result = await client.query(
    `UPDATE bookings b
     SET check_in = COALESCE($2::date, b.check_in),
         check_out = COALESCE($3::date, b.check_out),
         guests = COALESCE($4::int, b.guests),
         status = COALESCE($5::text, b.status),
         total_price = CASE
           WHEN $6::boolean THEN (COALESCE($3::date, b.check_out) - COALESCE($2::date, b.check_in)) * rt.base_price
           ELSE b.total_price
         END
     FROM rooms r
     JOIN room_types rt ON rt.id = r.room_type_id
     WHERE b.id = $1
       AND r.id = b.room_id
       AND ($4::int IS NULL OR rt.capacity >= $4::int)
     RETURNING b.id`,
    [id, checkIn || null, checkOut || null, guests || null, status || null, Boolean(reprice)]
  );
  return result.rows[0] || null;
}

async function cancel(client, id) {
  const result = await client.query(
    `UPDATE bookings
     SET status = 'cancelled'
     WHERE id = $1 AND status IN ('pending', 'confirmed')
     RETURNING id`,
    [id]
  );
  if (!result.rows[0]) {
    return null;
  }
  const refunded = await client.query(
    `UPDATE payments SET status = 'refunded'
     WHERE booking_id = $1 AND status = 'paid'
     RETURNING stripe_payment_intent`,
    [id]
  );
  const booking = await findById(id, client);
  // The caller refunds this Stripe payment before the transaction commits.
  booking.refundIntent = refunded.rows[0] ? refunded.rows[0].stripe_payment_intent : null;
  return booking;
}

async function paidIntent(id, client) {
  const result = await dbOf(client).query(
    `SELECT stripe_payment_intent
     FROM payments
     WHERE booking_id = $1 AND status = 'paid'`,
    [id]
  );
  return result.rows[0] ? result.rows[0].stripe_payment_intent : null;
}

async function markPaid(client, booking, paymentIntentId) {
  await client.query(
    `INSERT INTO payments (booking_id, amount, method, status, paid_at, stripe_payment_intent)
     VALUES ($1, $2, 'card', 'paid', NOW(), $3)`,
    [booking.id, booking.totalPrice, paymentIntentId]
  );
  const updated = await client.query(
    `UPDATE bookings SET status = 'confirmed'
     WHERE id = $1 AND status = 'pending'
     RETURNING id`,
    [booking.id]
  );
  if (!updated.rows[0]) {
    return null;
  }
  return findById(booking.id, client);
}

async function settle() {
  return withTransaction(async (client) => {
    const expired = await client.query(
      `UPDATE bookings
       SET status = 'cancelled'
       WHERE status = 'pending'
         AND created_at <= NOW() - INTERVAL '30 minutes'
         AND NOT EXISTS (
           SELECT 1 FROM payments p
           WHERE p.booking_id = bookings.id AND p.status = 'paid'
         )
       RETURNING id, user_id`
    );
    const finished = await client.query(
      `UPDATE bookings
       SET status = 'completed'
       WHERE status = 'confirmed'
         AND check_out <= CURRENT_DATE
       RETURNING id, user_id`
    );
    for (const row of expired.rows) {
      await audit.write(client, {
        userId: row.user_id,
        action: 'expire',
        entity: 'booking',
        entityId: row.id,
      });
    }
    for (const row of finished.rows) {
      await audit.write(client, {
        userId: row.user_id,
        action: 'complete',
        entity: 'booking',
        entityId: row.id,
      });
    }
    const ids = expired.rows.concat(finished.rows).map((row) => row.id);
    if (!ids.length) {
      return [];
    }
    const result = await client.query(`${BOOKING_SELECT} WHERE b.id = ANY($1::int[])`, [ids]);
    return result.rows.map(mapBooking);
  });
}

module.exports = {
  findById,
  list,
  create,
  update,
  cancel,
  markPaid,
  paidIntent,
  settle,
};
