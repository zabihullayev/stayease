const fs = require('fs');
const path = require('path');
const { Client } = require('pg');

require('dotenv').config({ path: path.join(__dirname, '../.env') });

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

function connectionConfig(connectionString) {
  const config = { connectionString };
  if (process.env.NODE_ENV === 'production') {
    // Managed Postgres certificates are often outside Node's trust store.
    config.ssl = { rejectUnauthorized: false };
  }
  return config;
}

function databaseName(databaseUrl) {
  const name = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ''));
  if (!IDENTIFIER.test(name)) {
    throw new Error('DATABASE_URL database name must be a simple identifier');
  }
  return name;
}

function adminConnectionString(databaseUrl) {
  const url = new URL(databaseUrl);
  url.pathname = '/postgres';
  return url.toString();
}

async function ensureDatabase(databaseUrl) {
  const name = databaseName(databaseUrl);
  const admin = new Client(connectionConfig(adminConnectionString(databaseUrl)));
  await admin.connect();
  try {
    const existing = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [name]);
    if (existing.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${name}"`);
      console.log(`Created database ${name}`);
    }
  } finally {
    await admin.end();
  }
}

async function connectTarget(databaseUrl) {
  const client = new Client(connectionConfig(databaseUrl));
  try {
    await client.connect();
    return client;
  } catch (err) {
    if (err.code !== '3D000') {
      throw err;
    }
  }

  await ensureDatabase(databaseUrl);
  const created = new Client(connectionConfig(databaseUrl));
  await created.connect();
  return created;
}

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set');
  }
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DB_RESET !== 'true') {
    throw new Error('Refusing to reset the database when NODE_ENV=production. Set ALLOW_DB_RESET=true to override.');
  }

  const client = await connectTarget(databaseUrl);
  const schema = fs.readFileSync(path.join(__dirname, '../db/schema.sql'), 'utf8');
  const seed = fs.readFileSync(path.join(__dirname, '../db/seed.sql'), 'utf8');

  try {
    await client.query('BEGIN');
    await client.query(schema);
    await client.query(seed);
    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr) {
      console.error(rollbackErr);
    }
    throw err;
  }

  const counts = await client.query(`
    SELECT
      (SELECT COUNT(*)::int FROM users) AS users,
      (SELECT COUNT(*)::int FROM room_types) AS room_types,
      (SELECT COUNT(*)::int FROM rooms) AS rooms,
      (SELECT COUNT(*)::int FROM amenities) AS amenities,
      (SELECT COUNT(*)::int FROM bookings) AS bookings,
      (SELECT COUNT(*)::int FROM payments) AS payments
  `);
  await client.end();
  console.log(`Database ${databaseName(databaseUrl)} initialised`, counts.rows[0]);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
