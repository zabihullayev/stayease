// Applies the files in db/migrations in name order. Unlike db:init it never
// drops tables, so it is the safe way to update a database that has real data.
// Every migration must be written so it can run again without harm.
const fs = require('fs');
const path = require('path');
const { Client } = require('pg');
const { sslConfig } = require('../src/db/ssl');

require('dotenv').config({ path: process.env.ENV_FILE || path.join(__dirname, '../.env') });

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('DATABASE_URL is not set');
  }
  const dir = path.join(__dirname, '../db/migrations');
  const files = fs.readdirSync(dir).filter((name) => name.endsWith('.sql')).sort();
  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: sslConfig() });
  await client.connect();
  try {
    for (const name of files) {
      await client.query(fs.readFileSync(path.join(dir, name), 'utf8'));
      console.log(`applied ${name}`);
    }
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error(err.message || err.code || err);
  process.exit(1);
});
