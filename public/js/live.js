const Live = {
  // Asks the server whether live updates are running. Only then is the
  // Socket.IO client loaded, so hosts without it (Vercel) show no errors.
  async connect(onBooking) {
    if (typeof onBooking !== 'function') return;
    let config;
    try {
      const response = await fetch('/api/config');
      config = await response.json();
    } catch (err) {
      return;
    }
    if (!config || !config.live) return;
    const script = document.createElement('script');
    script.src = '/socket.io/socket.io.js';
    script.addEventListener('load', () => {
      if (typeof io !== 'function') return;
      io().on('booking', onBooking);
    });
    document.head.append(script);
  },

  overlaps(stay, checkIn, checkOut) {
    if (!stay || !checkIn || !checkOut) return false;
    return stay.checkIn < checkOut && checkIn < stay.checkOut;
  },
};
