const bookings = require('../db/bookings');
const rooms = require('../db/rooms');
const reviews = require('../db/reviews');
const audit = require('../db/audit');
const { withTransaction } = require('../db/tx');
const { mapDbError } = require('../db/dbError');
const { httpError } = require('../middleware/httpError');
const { todayISO } = require('../validators/common');
const live = require('../live');
const housekeeping = require('../housekeeping');
const stripeCheckout = require('../payments/stripeCheckout');

function within48Hours(checkIn) {
  const start = new Date(`${checkIn}T00:00:00`);
  return start.getTime() - Date.now() <= 48 * 60 * 60 * 1000;
}

function assertOwnerOrAdmin(booking, user) {
  if (!booking || (user.role !== 'admin' && booking.userId !== user.id)) {
    throw httpError(404, 'Booking not found.');
  }
}

// Which status an admin may move a booking to, from each status.
// Cancelled and completed stays are final.
// Staff cannot cancel a stay the guest has already paid for. Only the guest
// can, within the cancellation window, so a refund is always the guest's choice.
function assertStaffMayCancel(booking, user) {
  const paid = booking.payment && booking.payment.status === 'paid';
  if (user.role === 'admin' && booking.userId !== user.id && paid) {
    throw httpError(400, 'Paid reservations cannot be cancelled by staff.');
  }
}

const STATUS_CHANGES = {
  pending: ['cancelled'],
  confirmed: ['cancelled', 'completed'],
  cancelled: [],
  completed: [],
};

function checkStatusChange(existing, status) {
  if (status === existing.status) {
    return;
  }
  const paid = existing.payment && existing.payment.status === 'paid';
  if (status === 'confirmed' && existing.status === 'pending' && paid) {
    return;
  }
  if (!STATUS_CHANGES[existing.status].includes(status)) {
    if (status === 'confirmed') {
      throw httpError(400, 'A stay is confirmed only after it is paid.');
    }
    throw httpError(400, `A ${existing.status} booking cannot be set to ${status}.`);
  }
  if (status === 'completed' && existing.checkIn > todayISO()) {
    throw httpError(400, 'A stay can be completed only after check-in.');
  }
}

// Cancels inside the caller's transaction. The Stripe refund is the last step,
// so if it fails the cancellation rolls back and nothing is out of step.
async function cancelAndRefund(client, bookingId, userId) {
  const cancelled = await bookings.cancel(client, bookingId);
  if (!cancelled) {
    throw httpError(400, 'This booking can no longer be changed.');
  }
  await audit.write(client, {
    userId,
    action: 'cancel',
    entity: 'booking',
    entityId: bookingId,
  });
  if (cancelled.refundIntent) {
    await stripeCheckout.refund(cancelled.refundIntent);
  }
  delete cancelled.refundIntent;
  return cancelled;
}

async function create(req, res) {
  await housekeeping.run();
  const { roomId, checkIn, checkOut, guests } = req.valid.body;
  const room = await rooms.findRoom(roomId);
  if (!room) {
    throw httpError(404, 'Room not found.');
  }
  if (room.status !== 'available') {
    throw httpError(400, 'This room is not available.');
  }
  if (guests > room.capacity) {
    throw httpError(400, 'This room cannot hold that many guests.');
  }

  try {
    const booking = await withTransaction(async (client) => {
      const inserted = await bookings.create(client, {
        userId: req.user.id,
        roomId,
        checkIn,
        checkOut,
        guests,
      });
      if (!inserted) {
        throw httpError(400, 'This room is not available.');
      }
      await audit.write(client, {
        userId: req.user.id,
        action: 'create',
        entity: 'booking',
        entityId: inserted.id,
      });
      return bookings.findById(inserted.id, client);
    });
    live.bookingChanged(booking, 'created');
    res.status(201).json(booking);
  } catch (err) {
    if (err.status) {
      throw err;
    }
    // 23P01 is raised by the exclusion constraint. An availability check
    // before insert cannot close the race between two concurrent bookings.
    throw mapDbError(err);
  }
}

async function mine(req, res) {
  await housekeeping.run();
  const result = await bookings.list({ userId: req.user.id });
  res.status(200).json(result);
}

async function list(req, res) {
  await housekeeping.run();
  const result = await bookings.list({
    status: req.valid.query.status,
    date: req.valid.query.date,
    guest: req.valid.query.guest,
  });
  res.status(200).json(result);
}

async function update(req, res) {
  const existing = await bookings.findById(req.valid.params.id);
  assertOwnerOrAdmin(existing, req.user);

  const isAdmin = req.user.role === 'admin';
  const { checkIn, checkOut, guests, status } = req.valid.body;
  if (!isAdmin && status) {
    throw httpError(403, 'You do not have access to this.');
  }
  if (!isAdmin) {
    if (existing.status !== 'pending' || within48Hours(existing.checkIn)) {
      throw httpError(400, 'This booking can no longer be changed.');
    }
  }
  if (status) {
    checkStatusChange(existing, status);
  }
  if (status === 'cancelled') {
    assertStaffMayCancel(existing, req.user);
  }
  if (['cancelled', 'completed'].includes(existing.status) && (checkIn || checkOut || guests)) {
    throw httpError(400, 'This booking can no longer be changed.');
  }

  const nextCheckIn = checkIn || existing.checkIn;
  const nextCheckOut = checkOut || existing.checkOut;
  const nextGuests = guests || existing.guests;
  if (nextCheckOut <= nextCheckIn) {
    throw httpError(400, 'Check-out must be after check-in.');
  }
  if ((checkIn || checkOut) && nextCheckIn < todayISO()) {
    throw httpError(400, 'Check-in cannot be in the past.');
  }
  if (nextGuests > existing.capacity) {
    throw httpError(400, 'This room cannot hold that many guests.');
  }

  try {
    const booking = await withTransaction(async (client) => {
      if (status === 'cancelled' && existing.status !== 'cancelled') {
        return cancelAndRefund(client, existing.id, req.user.id);
      }
      const updated = await bookings.update(client, existing.id, {
        checkIn,
        checkOut,
        guests,
        status: status === 'cancelled' ? null : status,
        reprice: Boolean(checkIn || checkOut),
      });
      if (!updated) {
        throw httpError(400, 'This room cannot hold that many guests.');
      }
      await audit.write(client, {
        userId: req.user.id,
        action: 'update',
        entity: 'booking',
        entityId: existing.id,
      });
      return bookings.findById(existing.id, client);
    });
    live.bookingChanged(booking, booking.status === 'cancelled' ? 'cancelled' : 'updated');
    res.status(200).json(booking);
  } catch (err) {
    if (err.status) {
      throw err;
    }
    throw mapDbError(err);
  }
}

async function cancel(req, res) {
  const existing = await bookings.findById(req.valid.params.id);
  assertOwnerOrAdmin(existing, req.user);
  if (!['pending', 'confirmed'].includes(existing.status)) {
    throw httpError(400, 'This booking can no longer be changed.');
  }
  assertStaffMayCancel(existing, req.user);
  const unpaid = existing.status === 'pending' && !existing.payment;
  if (req.user.role !== 'admin' && !unpaid && within48Hours(existing.checkIn)) {
    throw httpError(400, 'Cancellations are closed within 48 hours of check-in.');
  }

  const booking = await withTransaction(
    (client) => cancelAndRefund(client, existing.id, req.user.id)
  );
  live.bookingChanged(booking, 'cancelled');
  res.status(200).json(booking);
}

async function payableBooking(req) {
  await housekeeping.run();
  const existing = await bookings.findById(req.valid.params.id);
  if (!existing || existing.userId !== req.user.id) {
    throw httpError(404, 'Booking not found.');
  }
  if (existing.status !== 'pending') {
    throw httpError(400, 'This booking can no longer be paid.');
  }
  if (existing.payment) {
    throw httpError(409, 'This booking has already been paid.');
  }
  return existing;
}

async function pay(req, res) {
  const existing = await payableBooking(req);
  const url = await stripeCheckout.createCheckout(existing, req.user);
  res.status(200).json({ url });
}

async function confirmPayment(req, res) {
  await housekeeping.run();
  const existing = await bookings.findById(req.valid.params.id);
  if (!existing || existing.userId !== req.user.id) {
    throw httpError(404, 'Booking not found.');
  }
  const session = await stripeCheckout.retrieve(req.valid.body.sessionId);
  if (!stripeCheckout.matches(session, existing, req.user)) {
    throw httpError(400, 'This payment could not be confirmed.');
  }
  const intentId = session.payment_intent;

  if (existing.payment && existing.payment.status === 'paid') {
    const stored = await bookings.paidIntent(existing.id);
    if (stored === intentId) {
      res.status(200).json(existing);
      return;
    }
    await stripeCheckout.refund(intentId);
    throw httpError(409, 'This booking has already been paid.');
  }
  if (existing.status !== 'pending') {
    await stripeCheckout.refund(intentId);
    throw httpError(400, 'This booking can no longer be paid.');
  }

  try {
    const booking = await withTransaction(async (client) => {
      const paid = await bookings.markPaid(client, existing, intentId);
      if (!paid) {
        throw httpError(400, 'This booking can no longer be paid.');
      }
      await audit.write(client, {
        userId: req.user.id,
        action: 'pay',
        entity: 'booking',
        entityId: existing.id,
      });
      return paid;
    });
    live.bookingChanged(booking, 'paid');
    res.status(201).json(booking);
  } catch (err) {
    try {
      await stripeCheckout.refund(intentId);
    } catch (refundErr) {
      err.cause = refundErr;
    }
    if (err.status) throw err;
    throw mapDbError(err, { unique: 'This booking has already been paid.' });
  }
}

async function review(req, res) {
  const existing = await bookings.findById(req.valid.params.id);
  if (!existing || existing.userId !== req.user.id) {
    throw httpError(404, 'Booking not found.');
  }
  if (existing.status !== 'completed') {
    throw httpError(400, 'You can review a stay after it is completed.');
  }
  if (existing.review) {
    throw httpError(409, 'This stay already has a review.');
  }

  try {
    const created = await withTransaction(async (client) => {
      const saved = await reviews.create(client, {
        bookingId: existing.id,
        userId: req.user.id,
        roomId: existing.roomId,
        rating: req.valid.body.rating,
        comment: req.valid.body.comment,
      });
      await audit.write(client, {
        userId: req.user.id,
        action: 'review',
        entity: 'booking',
        entityId: existing.id,
      });
      return saved;
    });
    res.status(201).json(created);
  } catch (err) {
    if (err.status) {
      throw err;
    }
    throw mapDbError(err, { unique: 'This stay already has a review.' });
  }
}

module.exports = { create, mine, list, update, cancel, pay, confirmPayment, review };
