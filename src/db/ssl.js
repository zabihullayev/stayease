// Shared by the app's connection pool and scripts/init-db.js, so every
// production connection is set up the same way.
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

module.exports = { sslConfig };
