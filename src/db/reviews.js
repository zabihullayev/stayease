const pool = require('./pool');

function mapReview(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    bookingId: row.booking_id,
    roomId: row.room_id,
    rating: row.rating,
    comment: row.comment,
    createdAt: row.created_at,
    guestName: row.guest_name,
  };
}

async function create(client, { bookingId, userId, roomId, rating, comment }) {
  const result = await client.query(
    `INSERT INTO reviews (booking_id, user_id, room_id, rating, comment)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, booking_id, room_id, rating, comment, created_at`,
    [bookingId, userId, roomId, rating, comment]
  );
  return mapReview(result.rows[0]);
}

async function listByRoom(roomId) {
  const result = await pool.query(
    `SELECT rv.id, rv.booking_id, rv.room_id, rv.rating, rv.comment, rv.created_at,
            u.name AS guest_name
     FROM reviews rv
     JOIN users u ON u.id = rv.user_id
     WHERE rv.room_id = $1
     ORDER BY rv.created_at DESC, rv.id DESC`,
    [roomId]
  );
  return result.rows.map(mapReview);
}

module.exports = { create, listByRoom };
