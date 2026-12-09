const { Server } = require('socket.io');

let io;

function attach(server, origin) {
  io = new Server(server, {
    cors: { origin },
  });
  return io;
}

// True only when a long-running server attached Socket.IO (src/server.js).
// On Vercel there is no persistent process, so live updates are off.
function enabled() {
  return Boolean(io);
}

function bookingChanged(booking, action) {
  if (!io || !booking) return;
  io.emit('booking', {
    action,
    roomId: booking.roomId,
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    status: booking.status,
  });
}

module.exports = { attach, enabled, bookingChanged };
