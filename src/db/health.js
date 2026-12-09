const pool = require('./pool');

function ping() {
  return pool.query('SELECT 1 AS ok');
}

module.exports = { ping };
