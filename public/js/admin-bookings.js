document.body.classList.add('desk');
const alertBox = document.querySelector('#page-alert');
const cards = document.querySelector('#booking-cards');

UI.requireUser('/admin-bookings.html', 'admin').then((user) => {
  if (!user) return;
  document.querySelector('main').hidden = false;
  load();
  Live.connect(() => load());
});

document.querySelector('#filter-form').addEventListener('submit', (event) => {
  event.preventDefault();
  load();
});

function isPaid(booking) {
  return Boolean(booking.payment && booking.payment.status === 'paid');
}

function paymentLabel(booking) {
  if (!booking.payment) return 'Not paid';
  return booking.payment.status === 'paid' ? 'Paid' : booking.payment.status[0].toUpperCase() + booking.payment.status.slice(1);
}

function load() {
  cards.replaceChildren(UI.loader('Loading reservations'));
  const query = new URLSearchParams();
  const status = document.querySelector('#status').value;
  const date = document.querySelector('#stay-date').value;
  const guest = document.querySelector('#guest').value.trim();
  if (status) query.set('status', status);
  if (date) query.set('date', date);
  if (guest) query.set('guest', guest);
  API.request(`/api/bookings${query.toString() ? `?${query.toString()}` : ''}`).then((bookings) => {
    cards.replaceChildren();
    if (!bookings.length) {
      cards.append(UI.el('p', 'text-secondary', 'No bookings match.'));
      return;
    }
    bookings.forEach((booking) => cards.append(bookingCard(booking)));
  }).catch((err) => {
    cards.replaceChildren();
    UI.showAlert(alertBox, err.message);
  });
}

function bookingCard(booking) {
  const card = UI.el('button', 'reservation-card');
  card.type = 'button';
  card.setAttribute('aria-label', `Reservation ${booking.id}, ${booking.guest.name}, room ${booking.roomNumber}. Show details.`);
  const top = UI.el('div', 'reservation-top');
  top.append(UI.el('strong', '', booking.guest.name), UI.status(booking.status));
  const pay = UI.el('span', `pay-tag ${isPaid(booking) ? 'pay-tag-paid' : ''}`, paymentLabel(booking));
  card.append(
    top,
    UI.el('div', 'small text-secondary text-truncate', booking.guest.email),
    UI.el('div', 'mt-2', `Room ${booking.roomNumber} · ${booking.roomType}`),
    UI.el('div', 'small', `${UI.formatDate(booking.checkIn)} – ${UI.formatDate(booking.checkOut)}`),
  );
  const bottom = UI.el('div', 'reservation-bottom');
  bottom.append(UI.el('strong', '', UI.money(booking.totalPrice)), pay);
  card.append(bottom);
  card.addEventListener('click', () => openDetails(booking));
  return card;
}

function detailRow(list, label, value) {
  list.append(UI.el('dt', '', label), UI.el('dd', '', value));
}

function openDetails(booking) {
  const body = UI.el('div', '');
  const list = UI.el('dl', 'detail-list');
  const nights = UI.nights(booking.checkIn, booking.checkOut);
  detailRow(list, 'Reservation', `#${booking.id}`);
  detailRow(list, 'Status', booking.status);
  detailRow(list, 'Guest', booking.guest.name);
  detailRow(list, 'Email', booking.guest.email);
  detailRow(list, 'Room', `${booking.roomNumber} · ${booking.roomType}`);
  detailRow(list, 'Check-in', UI.formatDate(booking.checkIn));
  detailRow(list, 'Check-out', UI.formatDate(booking.checkOut));
  detailRow(list, 'Nights', String(nights));
  detailRow(list, 'Guests', String(booking.guests));
  detailRow(list, 'Total', UI.money(booking.totalPrice));
  detailRow(list, 'Payment', paymentLabel(booking));
  if (booking.payment) {
    detailRow(list, 'Paid amount', UI.money(booking.payment.amount));
    detailRow(list, 'Method', booking.payment.method || '—');
    if (booking.payment.paidAt) detailRow(list, 'Paid on', new Date(booking.payment.paidAt).toLocaleString('en-GB'));
  }
  detailRow(list, 'Booked on', new Date(booking.createdAt).toLocaleString('en-GB'));
  if (booking.review) {
    detailRow(list, 'Review', `${booking.review.rating}/5${booking.review.comment ? ` – ${booking.review.comment}` : ''}`);
  }
  body.append(list);

  const close = UI.el('button', 'btn btn-outline-secondary', 'Close');
  close.type = 'button';
  const buttons = [close];
  const open = ['pending', 'confirmed'].includes(booking.status);
  if (open && isPaid(booking)) {
    body.append(UI.el('p', 'small text-secondary mb-0', 'This reservation is paid, so staff cannot cancel it. Only the guest can cancel a paid stay.'));
  } else if (open) {
    const cancel = UI.el('button', 'btn btn-outline-danger', 'Cancel reservation');
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      box.close();
      UI.confirm(`Cancel reservation #${booking.id}?`, `${booking.guest.name}'s stay in room ${booking.roomNumber} (${UI.formatDate(booking.checkIn)} – ${UI.formatDate(booking.checkOut)}) will be cancelled.`, 'Yes, cancel it', async () => {
        await API.request(`/api/bookings/${booking.id}`, { method: 'DELETE' });
        UI.toast('Cancelled successfully.');
        load();
      });
    });
    buttons.unshift(cancel);
  }
  const box = UI.dialog(`Reservation #${booking.id}`, body, buttons);
  close.addEventListener('click', () => box.close());
  close.focus();
}
