const pool = require('./pool');

function dbOf(client) {
  return client || pool;
}

async function write(client, { userId, action, entity, entityId }) {
  await dbOf(client).query(
    'INSERT INTO audit_log (user_id, action, entity, entity_id) VALUES ($1, $2, $3, $4)',
    [userId, action, entity, entityId ?? null]
  );
}

async function listForUser(userId) {
  const result = await pool.query(
    `SELECT a.id, a.action, a.entity, a.entity_id, a.created_at
     FROM audit_log a
     WHERE a.user_id = $1
       AND (
         a.entity = 'user'
         OR (
           a.entity = 'booking'
           AND EXISTS (
             SELECT 1 FROM bookings b
             WHERE b.id = a.entity_id AND b.user_id = $1
           )
         )
       )
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT 100`,
    [userId]
  );
  return result.rows.map((row) => ({
    id: row.id,
    action: row.action,
    entity: row.entity,
    entityId: row.entity_id,
    createdAt: row.created_at,
  }));
}

async function list(limit) {
  const result = await pool.query(
    `SELECT a.id, a.action, a.entity, a.entity_id, a.created_at,
            u.name AS user_name, u.email AS user_email
     FROM audit_log a
     JOIN users u ON u.id = a.user_id
     ORDER BY a.created_at DESC, a.id DESC
     LIMIT $1`,
    [limit]
  );
  return result.rows.map((row) => ({
    id: row.id,
    action: row.action,
    entity: row.entity,
    entityId: row.entity_id,
    createdAt: row.created_at,
    user: { name: row.user_name, email: row.user_email },
  }));
}

module.exports = { write, list, listForUser };
