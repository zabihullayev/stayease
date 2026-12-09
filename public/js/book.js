const params = new URLSearchParams(window.location.search);
const roomId = params.get('roomId') || '';
const checkIn = params.get('checkIn') || '';
const checkOut = params.get('checkOut') || '';
const guests = params.get('guests') || '';
const alertBox = document.querySelector('#page-alert');
const summary = document.querySelector('#summary');

UI.mountHeader('/bookings.html').then((user) => openBooking(user));

function openBooking(user) {
  const sessionId = params.get('session_id') || '';
  const bookingId = params.get('bookingId') || '';
  if (sessionId || bookingId) {
    if (!user) {
      window.location.href = `/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
      return;
    }
    if (sessionId) {
      confirmStripe(bookingId, sessionId);
      return;
    }
    resumeBooking(bookingId, params.get('payment') === 'cancelled');
    return;
  }
  loadSummary(user);
}

function loadSummary(user) {
  const dateMessage = Validate.dates(checkIn, checkOut);
  const guestMessage = Validate.guests(guests);
  if (!/^\d+$/.test(roomId) || dateMessage || guestMessage) {
    summary.append(UI.el('p', '', dateMessage || guestMessage || 'Choose a room before booking.'));
    return;
  }
  summary.replaceChildren(UI.loading('Checking this room', 'trip', 1));
  const query = new URLSearchParams({ checkIn, checkOut, guests });
  Promise.all([
    API.request(`/api/rooms/${roomId}`),
    API.request(`/api/rooms?${query.toString()}`),
  ]).then(([room, available]) => {
    summary.className = 'checkout';
    summary.replaceChildren();
    const free = available.some((item) => item.id === room.id);
    const nights = UI.nights(checkIn, checkOut);
    const total = nights * Number(room.basePrice);
    const left = UI.el('div', '');
    left.append(UI.el('h1', 'h3', 'Request to book'));
    left.append(UI.el('h2', 'h5 mt-4', 'Your trip'));
    left.append(UI.el('p', 'mb-1', `${UI.formatDate(checkIn)} – ${UI.formatDate(checkOut)}`));
    left.append(UI.el('p', 'muted', `${guests} guests · ${nights} nights`));
    left.append(UI.el('p', 'mt-3', room.description || 'A quiet room in the house.'));
    const right = UI.el('aside', 'trip-card');
    const row = UI.el('div', 'trip');
    const photo = UI.el('div', 'trip-photo');
    const img = UI.el('img');
    img.alt = '';
    img.src = UI.photo(room.typeName, room.imageUrl, room.roomNumber);
    photo.append(img);
    const copy = UI.el('div', '');
    copy.append(UI.el('p', 'muted mb-1', 'StayEase'));
    copy.append(UI.el('h2', 'h5', `Room ${room.roomNumber}`));
    copy.append(UI.el('p', 'muted mb-0', room.typeName));
    row.append(photo, copy);
    right.append(row);
    const lines = UI.el('div', 'price-lines');
    const stayLine = UI.el('div');
    stayLine.append(UI.el('span', '', `${UI.money(room.basePrice)} x ${nights} nights`), UI.el('span', '', UI.money(total)));
    const totalLine = UI.el('div', 'total');
    totalLine.append(UI.el('span', '', 'Total'), UI.el('span', '', UI.money(total)));
    lines.append(stayLine, totalLine);
    right.append(lines);
    right.append(UI.el('p', 'muted', 'The server charges this total. Card details are not stored.'));
    if (!free || room.status !== 'available') {
      right.append(UI.el('p', 'mt-3', 'This room is not free for those dates.'));
      summary.append(left, right);
      return;
    }
    const button = UI.el('button', 'reserve-btn mt-3', user ? 'Confirm and pay' : 'Sign in to book');
    button.type = 'button';
    button.addEventListener('click', () => {
      if (!user) {
        window.location.href = `/login.html?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
        return;
      }
      createBooking(button);
    });
    right.append(button);
    summary.append(left, right);
  }).catch((err) => {
    summary.replaceChildren();
    UI.showAlert(alertBox, err.message);
  });
}

async function createBooking(button) {
  UI.setBusy(button, true, 'Requesting…');
  try {
    const booking = await API.request('/api/bookings', {
      method: 'POST',
      body: JSON.stringify({
        roomId: Number(roomId),
        checkIn,
        checkOut,
        guests: Number(guests),
      }),
    });
    showPayment(booking);
  } catch (err) {
    UI.showAlert(alertBox, err.message);
    UI.setBusy(button, false, 'Request booking');
  }
}

function showPayment(booking) {
  summary.className = 'panel';
  summary.replaceChildren();
  summary.append(UI.el('h1', 'h3', 'Payment'));
  summary.append(UI.el('p', 'muted', `Room ${booking.roomNumber} · ${UI.formatDate(booking.checkIn)} to ${UI.formatDate(booking.checkOut)}`));
  const methods = UI.el('div', 'pay-methods');
  const cardRow = UI.el('div', 'pay-method selected');
  cardRow.append(UI.el('span', '', 'Card'), UI.el('span', 'check', '✓'));
  methods.append(cardRow);
  summary.append(methods);
  const bank = UI.el('div', 'bank-card');
  bank.append(UI.el('p', '', 'StayEase'));
  bank.append(UI.el('p', '', 'Stripe test checkout'));
  const total = UI.el('p', '');
  total.append(UI.el('strong', '', UI.money(booking.totalPrice)));
  bank.append(total);
  summary.append(bank);
  summary.append(UI.el('p', 'muted', 'Pay within 30 minutes or the room is released. The card is entered on Stripe’s test checkout, not stored here. Use 4242 4242 4242 4242, any future date, and any 3-digit code. No real charge is made.'));
  const actions = UI.el('div', 'd-flex flex-wrap gap-2 mt-3');
  const button = UI.el('button', 'btn btn-black', 'Pay with card');
  button.type = 'button';
  button.addEventListener('click', () => startCheckout(booking.id, button));
  const cancel = UI.el('button', 'btn btn-outline-danger', 'Cancel booking');
  cancel.type = 'button';
  cancel.addEventListener('click', () => {
    UI.askCancel(cancel, () => cancelUnpaid(booking.id));
  });
  actions.append(button, cancel);
  summary.append(actions);
}

async function cancelUnpaid(bookingId) {
  try {
    await API.request(`/api/bookings/${bookingId}`, { method: 'DELETE' });
    UI.saveNotice('Cancelled successfully.');
    window.location.href = '/bookings.html';
  } catch (err) {
    UI.showAlert(alertBox, err.message);
    throw err;
  }
}

async function startCheckout(bookingId, button) {
  UI.setBusy(button, true, 'Opening checkout…');
  try {
    const session = await API.request(`/api/bookings/${bookingId}/payment`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
    if (!session.url || !session.url.startsWith('https://checkout.stripe.com/')) {
      throw new Error('Payment could not be started. Try again.');
    }
    window.location.href = session.url;
  } catch (err) {
    UI.showAlert(alertBox, err.message);
    UI.setBusy(button, false, 'Pay with card');
  }
}

async function confirmStripe(bookingId, sessionId) {
  summary.replaceChildren(UI.loading('Confirming payment', 'trip', 1));
  try {
    const paid = await API.request(`/api/bookings/${bookingId}/payment/confirm`, {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    });
    showReceipt(paid);
  } catch (err) {
    summary.replaceChildren();
    UI.showAlert(alertBox, err.message);
  }
}

async function resumeBooking(bookingId, cancelled) {
  summary.replaceChildren(UI.loading('Loading payment', 'trip', 1));
  try {
    const mine = await API.request('/api/bookings/my');
    const booking = mine.find((item) => String(item.id) === String(bookingId));
    summary.replaceChildren();
    if (!booking) {
      summary.append(UI.el('p', '', 'Choose a room before booking.'));
      return;
    }
    if (booking.payment && booking.payment.status === 'paid') {
      showReceipt(booking);
      return;
    }
    if (cancelled) {
      UI.showAlert(alertBox, 'Payment was not completed. The room is still held for a short time.');
    }
    showPayment(booking);
  } catch (err) {
    summary.replaceChildren();
    UI.showAlert(alertBox, err.message);
  }
}

function showReceipt(paid) {
  summary.className = 'panel';
  summary.replaceChildren();
  summary.append(UI.el('h1', 'h3', 'You are booked'));
  UI.toast('Payment completed.');
  summary.append(UI.el('p', 'muted', 'This receipt uses the total calculated by the server.'));
  const lines = UI.el('div', 'price-lines');
  [
    ['Room', `Room ${paid.roomNumber}`],
    ['Dates', `${UI.formatDate(paid.checkIn)} – ${UI.formatDate(paid.checkOut)}`],
    ['Guests', String(paid.guests)],
  ].forEach(([label, value]) => {
    const row = UI.el('div');
    row.append(UI.el('span', '', label), UI.el('span', '', value));
    lines.append(row);
  });
  const total = UI.el('div', 'total');
  total.append(UI.el('span', '', 'Total paid'), UI.el('span', '', UI.money(paid.totalPrice)));
  lines.append(total);
  summary.append(lines);
  const link = UI.el('a', 'btn btn-black mt-3', 'View trips');
  link.href = '/bookings.html';
  summary.append(link);
}
