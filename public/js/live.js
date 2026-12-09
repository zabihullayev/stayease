const Live = {
  connect(onBooking) {
    if (typeof io !== 'function' || typeof onBooking !== 'function') return;
    const socket = io();
    socket.on('booking', onBooking);
  },

  overlaps(stay, checkIn, checkOut) {
    if (!stay || !checkIn || !checkOut) return false;
    return stay.checkIn < checkOut && checkIn < stay.checkOut;
  },
};
