document.body.classList.add('desk');
const alertBox = document.querySelector('#page-alert');
const rows = document.querySelector('#booking-rows');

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

function load() {
  rows.replaceChildren(UI.loaderRow(6, 'Loading reservations'));
  const query = new URLSearchParams();
  const status = document.querySelector('#status').value;
  const date = document.querySelector('#stay-date').value;
  const guest = document.querySelector('#guest').value.trim();
  if (status) query.set('status', status);
  if (date) query.set('date', date);
  if (guest) query.set('guest', guest);
  API.request(`/api/bookings${query.toString() ? `?${query.toString()}` : ''}`).then((bookings) => {
    rows.replaceChildren();
    if (!bookings.length) {
      const row = document.createElement('tr');
      const cell = UI.el('td', '', 'No bookings match.');
      cell.colSpan = 6;
      row.append(cell);
      rows.append(row);
      return;
    }
    bookings.forEach((booking) => rows.append(bookingRow(booking)));
  }).catch((err) => UI.showAlert(alertBox, err.message));
}

function bookingRow(booking) {
  const row = document.createElement('tr');
  const guest = UI.el('td', '');
  guest.append(UI.el('div', '', booking.guest.name), UI.el('div', 'small text-secondary', booking.guest.email));
  row.append(guest);
  row.append(UI.el('td', '', `${booking.roomNumber} · ${booking.roomType}`));
  row.append(UI.el('td', '', `${UI.formatDate(booking.checkIn)} – ${UI.formatDate(booking.checkOut)}`));
  row.append(UI.el('td', '', UI.money(booking.totalPrice)));
  const statusCell = UI.el('td', '');
  statusCell.append(UI.status(booking.status));
  row.append(statusCell);
  const actions = UI.el('td', '');
  if (['pending', 'confirmed'].includes(booking.status)) {
    const cancel = UI.el('button', 'btn btn-sm btn-outline-danger', 'Cancel');
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      UI.askCancel(cancel, async () => {
        try {
          await API.request(`/api/bookings/${booking.id}`, { method: 'DELETE' });
          UI.toast('Cancelled successfully.');
          load();
        } catch (err) {
          UI.showAlert(alertBox, err.message);
          throw err;
        }
      });
    });
    actions.append(cancel);
  }
  row.append(actions);
  return row;
}
