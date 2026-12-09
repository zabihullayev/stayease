const bookings = require('./db/bookings');
const live = require('./live');

let pending = null;

async function run() {
  if (pending) return pending;
  pending = settle().finally(() => {
    pending = null;
  });
  return pending;
}

async function settle() {
  const changed = await bookings.settle();
  changed.forEach((booking) => {
    live.bookingChanged(booking, booking.status === 'completed' ? 'completed' : 'expired');
  });
  return changed;
}

function start() {
  run().catch((err) => {
    console.error('housekeeping failed', err.message);
  });
  setInterval(() => {
    run().catch((err) => {
      console.error('housekeeping failed', err.message);
    });
  }, 60 * 1000);
}

module.exports = { run, start };
