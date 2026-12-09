const pool = require('./pool');

async function withTransaction(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error(rollbackErr);
    }
    throw err;
  } finally {
    client.release();
  }
}

module.exports = { withTransaction };
