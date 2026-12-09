const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// A short fingerprint of the stored password hash goes into every token.
// Changing or resetting the password changes the hash, so every token
// issued before that no longer matches and is rejected.
function passwordFingerprint(passwordHash) {
  return crypto.createHash('sha256').update(String(passwordHash)).digest('hex').slice(0, 16);
}

function signUser(user, passwordHash) {
  return jwt.sign(
    { sub: String(user.id), role: user.role, pwd: passwordFingerprint(passwordHash) },
    process.env.JWT_SECRET,
    { expiresIn: '7d', algorithm: 'HS256' }
  );
}

function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });
}

function fingerprintMatches(payload, passwordHash) {
  const expected = Buffer.from(passwordFingerprint(passwordHash));
  const given = Buffer.from(String(payload.pwd || ''));
  return given.length === expected.length && crypto.timingSafeEqual(given, expected);
}

module.exports = { signUser, verifyToken, fingerprintMatches };
