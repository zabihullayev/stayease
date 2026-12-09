const { Server } = require('socket.io');

let io;

function attach(server, origin) {
  io = new Server(server, {
    cors: { origin },
  });
  return io;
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

module.exports = { attach, bookingChanged };
