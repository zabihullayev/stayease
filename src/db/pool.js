const path = require('path');
const { Pool, types } = require('pg');

// Keep DATE columns as YYYY-MM-DD strings. Parsing them as JS Date values
// shifts the calendar day across time zones.
types.setTypeParser(1082, (value) => value);

require('dotenv').config({ path: path.join(__dirname, '../../.env') });

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set');
}

// In production the connection is encrypted and the server certificate is
// verified. DATABASE_CA can hold the provider's CA certificate (PEM) when it is
// not in Node's trust store. DATABASE_SSL_VERIFY=false turns the check off and
// should only be used when the provider gives no CA to verify against.
function sslConfig() {
  if (process.env.NODE_ENV !== 'production') {
    return undefined;
  }
  const ssl = { rejectUnauthorized: process.env.DATABASE_SSL_VERIFY !== 'false' };
  if (process.env.DATABASE_CA) {
    ssl.ca = process.env.DATABASE_CA.replace(/\\n/g, '\n');
  }
  return ssl;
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
