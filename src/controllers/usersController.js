const bcrypt = require('bcrypt');
const users = require('../db/users');
const { signUser } = require('../auth/tokens');
const audit = require('../db/audit');
const bookings = require('../db/bookings');
const housekeeping = require('../housekeeping');
const { mapDbError } = require('../db/dbError');
const { httpError } = require('../middleware/httpError');

async function me(req, res) {
  res.status(200).json(req.user);
}

async function updateMe(req, res) {
  const { name, email, currentPassword } = req.valid.body;
  if (email !== req.user.email) {
    // The email is the sign-in name, so changing it needs the password.
    const row = await users.findByEmail(req.user.email);
    const matches = currentPassword ? await bcrypt.compare(currentPassword, row.password_hash) : false;
    if (!matches) {
      throw httpError(400, 'Enter your current password to change your email.');
    }
  }
  try {
    const user = await users.updateProfile(req.user.id, { name, email });
    await audit.write(null, { userId: req.user.id, action: 'update', entity: 'user', entityId: req.user.id });
    res.status(200).json(user);
  } catch (err) {
    throw mapDbError(err, { unique: 'An account with that email already exists.' });
  }
}

async function changePassword(req, res) {
  const row = await users.findByEmail(req.user.email);
  const matches = await bcrypt.compare(req.valid.body.currentPassword, row.password_hash);
  if (!matches) {
    throw httpError(400, 'Current password is incorrect.');
  }
  const passwordHash = await bcrypt.hash(req.valid.body.newPassword, 10);
  await users.updatePassword(req.user.id, passwordHash);
  await audit.write(null, {
    userId: req.user.id,
    action: 'change_password',
    entity: 'user',
    entityId: req.user.id,
  });
  // Older tokens stop working once the hash changes, so this browser gets a fresh one.
  res.status(200).json({ ok: true, token: signUser(req.user, passwordHash) });
}

async function history(req, res) {
  await housekeeping.run();
  const stays = await bookings.list({ userId: req.user.id });
  const events = await audit.listForUser(req.user.id);
  const payments = stays.filter((stay) => stay.payment).map((stay) => ({
    bookingId: stay.id,
    roomNumber: stay.roomNumber,
    roomType: stay.roomType,
    checkIn: stay.checkIn,
    checkOut: stay.checkOut,
    amount: stay.payment.amount,
    method: stay.payment.method,
    status: stay.payment.status,
    paidAt: stay.payment.paidAt,
  }));
  res.status(200).json({ stays, payments, events });
}

async function removeMe(req, res) {
  if (req.user.role !== 'guest') {
    throw httpError(403, 'The staff account cannot be deleted.');
  }
  const row = await users.findByEmail(req.user.email);
  const matches = await bcrypt.compare(req.valid.body.password, row.password_hash);
  if (!matches) {
    throw httpError(400, 'Password is incorrect.');
  }
  try {
    const removed = await users.removeAccount(req.user.id);
    if (!removed) {
      throw httpError(404, 'Account not found.');
    }
  } catch (err) {
    if (err.code === 'ACTIVE_STAYS') {
      throw httpError(409, 'Cancel your upcoming stays before deleting your profile.');
    }
    throw mapDbError(err);
  }
  res.status(200).json({ ok: true });
}

async function list(req, res) {
  res.status(200).json(await users.list());
}

module.exports = { me, updateMe, changePassword, history, removeMe, list };
