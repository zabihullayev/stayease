const path = require('path');
const { Pool, types } = require('pg');
const { sslConfig } = require('./ssl');

// Keep DATE columns as YYYY-MM-DD strings. Parsing them as JS Date values
// shifts the calendar day across time zones.
types.setTypeParser(1082, (value) => value);

require('dotenv').config({ path: path.join(__dirname, '../../.env') });

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: sslConfig(),
  // Each Vercel function instance opens its own pool, so keep it small there.
  max: process.env.VERCEL ? 3 : 10,
});

pool.on('error', (err) => {
  console.error('Unexpected database client error', err);
});

module.exports = pool;
