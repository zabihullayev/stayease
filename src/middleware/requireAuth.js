const { verifyToken, fingerprintMatches } = require('../auth/tokens');
const users = require('../db/users');
const { httpError } = require('./httpError');

function readToken(req) {
  const header = req.get('authorization') || '';
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  return match ? match[1] : null;
}

async function userFromToken(token) {
  const payload = verifyToken(token);
  const id = Number(payload.sub);
  if (!Number.isInteger(id)) {
    return null;
  }
  const row = await users.findAuthById(id);
  if (!row || !fingerprintMatches(payload, row.password_hash)) {
    return null;
  }
  return users.publicUser(row);
}

async function requireAuth(req, res, next) {
  const token = readToken(req);
  if (!token) {
    return next(httpError(401, 'Authentication required.'));
  }
  try {
    const user = await userFromToken(token);
    if (!user) {
      return next(httpError(401, 'Authentication required.'));
    }
    req.user = user;
    return next();
  } catch (err) {
    return next(httpError(401, 'Authentication required.'));
  }
}

async function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (!token) {
    return next();
  }
  try {
    const user = await userFromToken(token);
    if (user) {
      req.user = user;
    }
  } catch (err) {
    // A bad token on a public route leaves the request anonymous.
  }
  return next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (!req.user || req.user.role !== role) {
      return next(httpError(403, 'You do not have access to this.'));
    }
    return next();
  };
}

module.exports = { requireAuth, optionalAuth, requireRole };
