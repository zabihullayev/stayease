const pool = require('./pool');
const { withTransaction } = require('./tx');

function dbOf(client) {
  return client || pool;
}

function publicUser(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
}

async function findByEmail(email, client) {
  const result = await dbOf(client).query(
    'SELECT id, name, email, password_hash, role, created_at FROM users WHERE email = $1',
    [email]
  );
  return result.rows[0] || null;
}

async function findById(id, client) {
  const result = await dbOf(client).query(
    'SELECT id, name, email, role, created_at FROM users WHERE id = $1',
    [id]
  );
  return publicUser(result.rows[0]);
}

// Includes the password hash so a login token can be checked against the
// current password. Never send this row to the client.
async function findAuthById(id, client) {
  const result = await dbOf(client).query(
    'SELECT id, name, email, password_hash, role, created_at FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0] || null;
}

async function createGuest({ name, email, passwordHash }, client) {
  const result = await dbOf(client).query(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'guest')
     RETURNING id, name, email, role, created_at`,
    [name, email, passwordHash]
  );
  return publicUser(result.rows[0]);
}

async function updateProfile(id, { name, email }, client) {
  const result = await dbOf(client).query(
    `UPDATE users SET name = $1, email = $2
     WHERE id = $3
     RETURNING id, name, email, role, created_at`,
    [name, email, id]
  );
  return publicUser(result.rows[0]);
}

async function updatePassword(id, passwordHash, client) {
  await dbOf(client).query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, id]);
}

async function removeAccount(id) {
  return withTransaction(async (client) => {
    const active = await client.query(
      `SELECT id FROM bookings
       WHERE user_id = $1 AND status IN ('pending', 'confirmed')
       LIMIT 1`,
      [id]
    );
    if (active.rows[0]) {
      const err = new Error('Cancel your upcoming stays before deleting your profile.');
      err.code = 'ACTIVE_STAYS';
      throw err;
    }
    await client.query(
      `DELETE FROM reviews
       WHERE user_id = $1
          OR booking_id IN (SELECT id FROM bookings WHERE user_id = $1)`,
      [id]
    );
    await client.query(
      `DELETE FROM payments
       WHERE booking_id IN (SELECT id FROM bookings WHERE user_id = $1)`,
      [id]
    );
    await client.query('DELETE FROM bookings WHERE user_id = $1', [id]);
    await client.query('DELETE FROM audit_log WHERE user_id = $1', [id]);
    await client.query('DELETE FROM password_resets WHERE user_id = $1', [id]);
    const result = await client.query(
      `DELETE FROM users WHERE id = $1 AND role = 'guest' RETURNING id`,
      [id]
    );
    return result.rows[0] || null;
  });
}

async function list(client) {
  const result = await dbOf(client).query(
    'SELECT id, name, email, role, created_at FROM users ORDER BY created_at, id'
  );
  return result.rows.map(publicUser);
}

module.exports = {
  findByEmail,
  findById,
  findAuthById,
  publicUser,
  createGuest,
  updateProfile,
  updatePassword,
  removeAccount,
  list,
};
