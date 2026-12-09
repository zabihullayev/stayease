document.body.classList.add('desk');

const stats = document.querySelector('#stats');
const arrivals = document.querySelector('#arrivals');
const roomsBox = document.querySelector('#rooms');
const recent = document.querySelector('#recent');
const activity = document.querySelector('#activity');
const alertBox = document.querySelector('#page-alert');

UI.requireUser('/admin.html', 'admin').then((user) => {
  if (!user) return;
  document.querySelector('main').hidden = false;
  document.querySelector('#greeting').textContent = `Today, ${user.name.split(' ')[0]}`;
  loadDesk();
  Live.connect(loadDesk);
});

function loadDesk() {
  stats.append(UI.loader('Loading today'));
  Promise.all([
    API.request('/api/rooms?includeUnavailable=true'),
    API.request('/api/bookings'),
    API.request('/api/audit-log?limit=6'),
  ]).then(([rooms, bookings, entries]) => render(rooms, bookings, entries)).catch((err) => {
    stats.replaceChildren();
    UI.showAlert(alertBox, err.message);
  });
}

function render(rooms, bookings, entries) {
  const today = UI.today();
  const week = UI.addDays(today, 7);
  const openRooms = rooms.filter((room) => room.status !== 'maintenance');
  const maintenance = rooms.length - openRooms.length;
  const occupiedIds = new Set(
    bookings
      .filter((booking) => ['pending', 'confirmed'].includes(booking.status) && booking.checkIn <= today && today < booking.checkOut)
      .map((booking) => booking.roomId)
  );
  const occupancy = openRooms.length === 0 ? 0 : Math.round((occupiedIds.size / openRooms.length) * 100);
  const revenue = bookings.reduce((sum, booking) => {
    if (booking.payment && booking.payment.status === 'paid') return sum + Number(booking.payment.amount);
    return sum;
  }, 0);
  const upcoming = bookings
    .filter((booking) => ['pending', 'confirmed'].includes(booking.status) && booking.checkIn >= today && booking.checkIn <= week)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn));
  const unpaid = bookings.filter((booking) => booking.status === 'pending' && !booking.payment).length;

  stats.replaceChildren();
  stats.append(stat('Occupancy today', `${occupancy}%`, `${occupiedIds.size} of ${openRooms.length} rooms`));
  stats.append(stat('Check-ins this week', String(upcoming.length), 'Pending or confirmed'));
  stats.append(stat('Paid revenue', UI.money(revenue), 'Refunds excluded'));
  stats.append(stat('Awaiting payment', String(unpaid), `${maintenance} rooms in maintenance`));

  arrivals.replaceChildren();
  if (!upcoming.length) {
    arrivals.append(UI.el('p', 'muted', 'No check-ins in the next 7 days.'));
  } else {
    upcoming.forEach((booking) => arrivals.append(arrival(booking)));
  }

  roomsBox.replaceChildren();
  const available = rooms.filter((room) => room.status === 'available').length;
  roomsBox.append(meter('Available', available, rooms.length));
  roomsBox.append(meter('Occupied today', occupiedIds.size, rooms.length));
  roomsBox.append(meter('Maintenance', maintenance, rooms.length));

  recent.replaceChildren();
  const latest = bookings.slice().sort((a, b) => b.checkIn.localeCompare(a.checkIn)).slice(0, 6);
  if (!latest.length) {
    recent.append(UI.el('p', 'muted', 'No reservations yet.'));
  } else {
    latest.forEach((booking) => recent.append(arrival(booking)));
  }

  activity.replaceChildren();
  if (!entries.length) {
    activity.append(UI.el('p', 'muted mb-0', 'No recent actions.'));
  } else {
    entries.forEach((entry) => activity.append(actionRow(entry)));
  }
}

function actionRow(entry) {
  const row = UI.el('div', 'arrival');
  const copy = UI.el('div', '');
  copy.append(UI.el('strong', '', entry.user.name));
  const detail = entry.entityId == null ? entry.entity : `${entry.entity} ${entry.entityId}`;
  copy.append(UI.el('p', 'muted mb-0', `${entry.action} · ${detail}`));
  row.append(copy, UI.el('span', 'muted', new Date(entry.createdAt).toLocaleString('en-GB')));
  return row;
}

function stat(label, value, note) {
  const card = UI.el('article', 'stat-card');
  card.append(UI.el('span', '', label), UI.el('strong', '', value), UI.el('p', 'muted mb-0', note));
  return card;
}

function meter(label, count, total) {
  const block = UI.el('div', 'mb-3');
  const row = UI.el('div', 'price-row');
  row.append(UI.el('span', '', label), UI.el('strong', '', String(count)));
  const track = UI.el('div', 'meter');
  const fill = document.createElement('i');
  fill.style.width = `${total === 0 ? 0 : Math.round((count / total) * 100)}%`;
  track.append(fill);
  block.append(row, track);
  return block;
}

function arrival(booking) {
  const row = UI.el('div', 'arrival');
  const copy = UI.el('div', '');
  copy.append(UI.el('strong', '', `${booking.guest.name}`));
  copy.append(UI.el('p', 'muted mb-0', `Room ${booking.roomNumber} · ${UI.formatDate(booking.checkIn)} – ${UI.formatDate(booking.checkOut)}`));
  const side = UI.el('div', '');
  side.append(UI.status(booking.status));
  side.append(UI.el('p', 'mb-0 mt-1', UI.money(booking.totalPrice)));
  row.append(copy, side);
  return row;
}
