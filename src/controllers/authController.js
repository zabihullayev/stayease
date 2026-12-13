const bcrypt = require('bcrypt');
const users = require('../db/users');
const { signUser } = require('../auth/tokens');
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

module.exports = { register, login };
