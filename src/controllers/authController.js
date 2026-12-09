const bcrypt = require('bcrypt');
const users = require('../db/users');
const { signUser } = require('../auth/tokens');
const resets = require('../db/resets');
const audit = require('../db/audit');
const { mapDbError } = require('../db/dbError');
const { httpError } = require('../middleware/httpError');

const DUMMY_HASH = '$2a$10$//2zkGHiUBWJLNj7KqM5GOzWeAM4nJbWAPlnKBk/6j6ab2.WOiFlO';

async function register(req, res) {
  const { name, email, password } = req.valid.body;
  try {
    const passwordHash = await bcrypt.hash(password, 10);
    const user = await users.createGuest({ name, email, passwordHash });
    await audit.write(null, { userId: user.id, action: 'register', entity: 'user', entityId: user.id });
    res.status(201).json({ token: signUser(user, passwordHash), user });
  } catch (err) {
    throw mapDbError(err, { unique: 'An account with that email already exists.' });
  }
}

async function login(req, res) {
  const { email, password } = req.valid.body;
  const row = await users.findByEmail(email);
  const hash = row ? row.password_hash : DUMMY_HASH;
  const matches = await bcrypt.compare(password, hash);
  if (!row || !matches) {
    throw httpError(401, 'Invalid email or password.');
  }
  const user = {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
  };
  await audit.write(null, { userId: user.id, action: 'login', entity: 'user', entityId: user.id });
  res.status(200).json({ token: signUser(user, row.password_hash), user });
}

async function forgot(req, res) {
  const row = await users.findByEmail(req.valid.body.email);
  const body = { message: 'If that email has an account, a reset link is ready. It expires in 30 minutes.' };
  if (row) {
    const token = await resets.create(row.id);
    await audit.write(null, { userId: row.id, action: 'forgot_password', entity: 'user', entityId: row.id });
    // Only an explicit development setup shows the link. An unset NODE_ENV
    // on a host must never hand out reset links to anyone who asks.
    if (process.env.NODE_ENV === 'development') {
      body.resetUrl = `/reset.html?token=${token}`;
    }
  }
  res.status(200).json(body);
}

async function resetPassword(req, res) {
  const passwordHash = await bcrypt.hash(req.valid.body.password, 10);
  const userId = await resets.consume(req.valid.body.token, passwordHash);
  if (!userId) {
    throw httpError(400, 'This reset link is invalid or has expired.');
  }
  await audit.write(null, { userId, action: 'reset_password', entity: 'user', entityId: userId });
  res.status(200).json({ ok: true });
}

module.exports = { register, login, forgot, resetPassword };
