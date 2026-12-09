document.body.classList.add('desk');

const calendar = document.querySelector('#calendar');
const label = document.querySelector('#month-label');
const note = document.querySelector('#month-note');
const alertBox = document.querySelector('#page-alert');
const cursor = new Date();
cursor.setDate(1);
let rooms = [];
let bookings = [];

UI.requireUser('/admin.html', 'admin').then((user) => {
  if (!user) return;
  document.querySelector('main').hidden = false;
  loadCalendar();
  Live.connect(loadCalendar);
});

function loadCalendar() {
  calendar.replaceChildren(UI.loader('Loading calendar'));
  Promise.all([
    API.request('/api/rooms?includeUnavailable=true'),
    API.request('/api/bookings'),
  ]).then(([roomRows, bookingRows]) => {
    rooms = roomRows;
    bookings = bookingRows;
    draw();
  }).catch((err) => UI.showAlert(alertBox, err.message));
}

document.querySelector('#prev-month').addEventListener('click', () => {
  cursor.setMonth(cursor.getMonth() - 1);
  draw();
});
document.querySelector('#next-month').addEventListener('click', () => {
  cursor.setMonth(cursor.getMonth() + 1);
  draw();
});
document.querySelector('#today-month').addEventListener('click', () => {
  const now = new Date();
  cursor.setFullYear(now.getFullYear(), now.getMonth(), 1);
  draw();
});

function draw() {
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const days = new Date(year, month + 1, 0).getDate();
  const today = UI.today();
  label.textContent = cursor.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

  const board = UI.el('div', '');
  const head = UI.el('div', 'cal-head');
  head.append(UI.el('div', 'cal-corner', 'Room'));
  const dayRow = UI.el('div', 'cal-days');
  dayRow.style.setProperty('--days', String(days));
  for (let day = 1; day <= days; day += 1) {
    const iso = dayIso(year, month, day);
    const weekday = new Date(year, month, day).getDay();
    const cell = UI.el('div', 'cal-day');
    if (weekday === 0 || weekday === 6) cell.classList.add('weekend');
    if (iso === today) cell.classList.add('today');
    cell.append(UI.el('span', '', ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'][weekday]));
    cell.append(UI.el('strong', '', String(day)));
    dayRow.append(cell);
  }
  head.append(dayRow);

  const lines = UI.el('div', '');
  let stayCount = 0;
  rooms.forEach((room) => {
    const line = UI.el('div', 'cal-line');
    const name = UI.el('div', 'cal-room');
    name.append(UI.el('strong', '', room.roomNumber));
    name.append(UI.el('span', '', room.status === 'maintenance' ? 'Maintenance' : room.typeName));
    const track = UI.el('div', 'cal-track');
    track.style.setProperty('--days', String(days));
    for (let day = 1; day <= days; day += 1) {
      const iso = dayIso(year, month, day);
      const weekday = new Date(year, month, day).getDay();
      const bg = UI.el('span', 'cal-bg');
      if (weekday === 0 || weekday === 6) bg.classList.add('weekend');
      if (iso === today) bg.classList.add('today');
      bg.style.gridColumn = String(day);
      track.append(bg);
    }
    staysFor(room, year, month, days).forEach((stay) => {
      stayCount += 1;
      const bar = UI.el('span', `cal-stay ${stay.booking.status}`, stay.booking.guest.name);
      bar.style.gridColumn = `${stay.start} / ${stay.end}`;
      bar.setAttribute('aria-label', `${stay.booking.guest.name}, room ${room.roomNumber}, ${UI.formatDate(stay.booking.checkIn)} to ${UI.formatDate(stay.booking.checkOut)}`);
      track.append(bar);
    });
    line.append(name, track);
    lines.append(line);
  });
  board.append(head, lines);
  calendar.replaceChildren(board);
  note.textContent = stayCount === 0
    ? 'No stays this month. Checkout day stays open for the next guest.'
    : `${stayCount} stay${stayCount === 1 ? '' : 's'} this month. Checkout day stays open for the next guest.`;
}

function staysFor(room, year, month, days) {
  const monthStart = dayIso(year, month, 1);
  const monthEnd = dayIso(year, month, days);
  return bookings
    .filter((booking) => booking.roomId === room.id && ['pending', 'confirmed'].includes(booking.status) && booking.checkIn <= monthEnd && booking.checkOut > monthStart)
    .map((booking) => {
      const start = booking.checkIn < monthStart ? 1 : Number(booking.checkIn.slice(8, 10));
      const lastNight = addIsoDay(booking.checkOut, -1);
      const endDay = lastNight > monthEnd ? days : Number(lastNight.slice(8, 10));
      return { booking, start, end: endDay + 1 };
    });
}

function dayIso(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function addIsoDay(iso, amount) {
  const [year, month, day] = iso.split('-').map(Number);
  const date = new Date(year, month - 1, day + amount);
  return dayIso(date.getFullYear(), date.getMonth(), date.getDate());
}
