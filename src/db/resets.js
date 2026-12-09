const crypto = require('crypto');
const pool = require('./pool');
const { withTransaction } = require('./tx');

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function create(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query('DELETE FROM password_resets WHERE user_id = $1', [userId]);
  await pool.query(
    `INSERT INTO password_resets (user_id, token_hash, expires_at)
     VALUES ($1, $2, NOW() + INTERVAL '30 minutes')`,
    [userId, hashToken(token)]
  );
  return token;
}

async function consume(token, passwordHash) {
  const tokenHash = hashToken(String(token || ''));
  return withTransaction(async (client) => {
    const found = await client.query(
      `DELETE FROM password_resets
       WHERE token_hash = $1 AND expires_at > NOW()
       RETURNING user_id`,
      [tokenHash]
    );
    const row = found.rows[0];
    if (!row) return null;
    await client.query('UPDATE users SET password_hash = $1 WHERE id = $2', [passwordHash, row.user_id]);
    await client.query('DELETE FROM password_resets WHERE user_id = $1', [row.user_id]);
    return row.user_id;
  });
}

module.exports = { create, consume };
