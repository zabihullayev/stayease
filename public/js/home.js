UI.mountHeader('/');
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

const checkIn = document.querySelector('#check-in');
const checkOut = document.querySelector('#check-out');
const guests = document.querySelector('#guests');
const today = UI.today();
checkIn.min = today;
checkOut.min = UI.addDays(today, 1);
checkIn.value = UI.addDays(today, 1);
checkOut.value = UI.addDays(today, 3);
checkIn.addEventListener('change', () => {
  if (checkOut.value && checkOut.value <= checkIn.value) checkOut.value = UI.addDays(checkIn.value, 1);
  checkOut.min = UI.addDays(checkIn.value, 1);
});
UI.attachDatePicker(checkIn, checkOut);
guests.addEventListener('input', () => {
  if (selectedFloor) showFloor(selectedFloor);
});

document.querySelector('#search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const message = Validate.dates(checkIn.value, checkOut.value) || Validate.guests(guests.value);
  const alertBox = document.querySelector('#search-alert');
  if (message) {
    UI.showAlert(alertBox, message);
    return;
  }
  UI.showAlert(alertBox, '');
  const params = new URLSearchParams({
    checkIn: checkIn.value,
    checkOut: checkOut.value,
    guests: guests.value,
  });
  window.location.href = `/rooms.html?${params.toString()}`;
});

let allRooms = [];

API.request('/api/rooms').then((rooms) => {
  allRooms = rooms;
  if (selectedFloor) showFloor(selectedFloor);
}).catch(() => {
  allRooms = [];
});

const hero = document.querySelector('#hero');
const heroVideo = document.querySelector('#hero-video');
const floorStage = document.querySelector('#floor-stage');
const floorNames = {
  1: 'Lobby',
  2: 'Deluxe',
  3: 'Suites',
  4: 'Standard',
  5: 'Deluxe',
  6: 'Standard',
  8: 'Restaurant',
};
const floorBands = [
  { floor: 8, top: 13.0, height: 10.0 },
  { floor: 6, top: 23.6, height: 9.2 },
  { floor: 5, top: 32.8, height: 9.2 },
  { floor: 4, top: 42.0, height: 9.2 },
  { floor: 3, top: 51.2, height: 9.2 },
  { floor: 2, top: 60.4, height: 9.2 },
  { floor: 1, top: 69.8, height: 17.0 },
];
let selectedFloor = 0;
let floorsReady = false;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const floorLayer = document.querySelector('#hero-floors');

floorBands.forEach((band) => {
  const button = UI.el('button', 'hero-floor');
  button.type = 'button';
  button.dataset.floor = String(band.floor);
  button.style.top = `${band.top}%`;
  button.style.height = `${band.height}%`;
  button.setAttribute('aria-pressed', 'false');
  const label = band.floor === 8 ? 'Restaurant' : band.floor === 1 ? 'Lobby' : `Floor ${band.floor}`;
  button.append(UI.el('span', '', label));
  floorLayer.append(button);
});

document.querySelectorAll('.hero-floor').forEach((button) => {
  button.addEventListener('click', () => {
    const floor = Number(button.dataset.floor);
    selectedFloor = selectedFloor === floor ? 0 : floor;
    document.querySelectorAll('.hero-floor').forEach((item) => {
      const on = Number(item.dataset.floor) === selectedFloor;
      item.classList.toggle('picked', on);
      item.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    showFloor(selectedFloor);
  });
});

function showFloor(floor) {
  floorStage.replaceChildren();
  if (!floor) {
    floorStage.hidden = true;
    return;
  }
  floorStage.hidden = false;
  floorStage.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  const name = floorNames[floor];
  floorStage.append(UI.el('h2', 'h5', name ? `Floor ${floor} · ${name}` : `Floor ${floor}`));
  if (floor === 8 || floor === 1) {
    const message = floor === 8
      ? 'The top floor is the restaurant. It is not booked as a room.'
      : 'The first floor is the lobby, with registration and places to sit. There are no rooms on this floor.';
    floorStage.append(placeRow(floor));
    floorStage.append(UI.el('p', 'muted mb-0 mt-2', message));
    return;
  }
  const people = Number(guests.value);
  const onFloor = allRooms.filter((room) => room.floor === floor);
  const rooms = onFloor.filter((room) => !people || Number(room.capacity) >= people);
  if (!rooms.length) {
    const message = onFloor.length
      ? 'No rooms on this floor fit that many guests.'
      : 'No rooms are listed on this floor.';
    floorStage.append(UI.el('p', 'muted mb-0', message));
    return;
  }
  const row = UI.el('div', 'floor-rooms');
  rooms.forEach((room) => {
    const link = UI.el('a', 'floor-room');
    const next = new URLSearchParams({
      id: String(room.id),
      checkIn: checkIn.value,
      checkOut: checkOut.value,
      guests: guests.value,
    });
    link.href = `/room.html?${next.toString()}`;
    const img = UI.el('img');
    img.alt = '';
    img.src = UI.photo(room.typeName, room.imageUrl, room.roomNumber);
    const copy = UI.el('div', 'floor-room-copy');
    copy.append(UI.el('strong', 'floor-room-name', `Room ${room.roomNumber}`));
    copy.append(UI.el('p', '', `${room.typeName} · up to ${room.capacity} guests`));
    if (room.description) copy.append(UI.el('p', '', room.description));
    if (room.amenities.length) copy.append(UI.el('p', '', room.amenities.slice(0, 3).join(' · ')));
    const price = UI.el('p', 'night-price');
    price.append(UI.el('strong', '', UI.money(room.basePrice)), document.createTextNode(' night'));
    copy.append(price);
    if (Number(room.reviewCount) > 0) {
      copy.append(UI.el('p', '', `★ ${UI.ratingLabel(room.averageRating)}`));
    }
    link.append(img, copy);
    row.append(link);
  });
  floorStage.append(row);
}

const placePhotos = {
  1: [
    ['/images/lobby-registration.jpg?v=2', 'Registration'],
    ['https://images.pexels.com/photos/26729556/pexels-photo-26729556.jpeg?auto=compress&cs=tinysrgb&w=900', 'Seating'],
  ],
  8: [
    ['https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=80', 'Dining room'],
    ['https://images.pexels.com/photos/3201921/pexels-photo-3201921.jpeg?auto=compress&cs=tinysrgb&w=900', 'Restaurant'],
  ],
};

function placeRow(floor) {
  const row = UI.el('div', 'floor-rooms');
  placePhotos[floor].forEach(([src, label]) => {
    const card = UI.el('div', 'floor-room');
    const img = UI.el('img');
    img.alt = '';
    img.src = src;
    card.append(img, UI.el('strong', 'floor-room-name', label));
    row.append(card);
  });
  return row;
}

function revealFloors() {
  if (floorsReady) return;
  floorsReady = true;
  if (heroVideo) heroVideo.pause();
  hero.classList.add('is-close');
  if (skipButton) skipButton.hidden = true;
  if (selectedFloor) showFloor(selectedFloor);
}

function parkAtEnd(done) {
  let settled = false;
  hero.classList.add('is-parking');
  const finish = () => {
    if (settled) return;
    settled = true;
    heroVideo.pause();
    heroVideo.playbackRate = 1;
    hero.classList.remove('is-parking');
    done();
  };
  const run = () => {
    if (!Number.isFinite(heroVideo.duration) || heroVideo.duration <= 0) {
      heroVideo.addEventListener('loadedmetadata', run, { once: true });
      return;
    }
    heroVideo.muted = true;
    heroVideo.playbackRate = 8;
    heroVideo.addEventListener('ended', finish, { once: true });
    window.setTimeout(() => {
      if (!settled) finish();
    }, 2500);
    const attempt = heroVideo.play();
    if (!attempt) return;
    attempt.then(() => {
      const nearEnd = Math.max(0, heroVideo.duration - 0.5);
      if (heroVideo.currentTime < nearEnd) heroVideo.currentTime = nearEnd;
      return heroVideo.play();
    }).catch(() => {
      if (settled) return;
      hero.classList.remove('is-parking');
      done();
    });
  };
  run();
}

const skipButton = document.querySelector('#hero-skip');
const seenBuild = localStorage.getItem('stayease_seen_build_v2') === '1';

function rememberBuild() {
  localStorage.setItem('stayease_seen_build_v2', '1');
  revealFloors();
}

if (reduceMotion || !heroVideo || seenBuild) {
  if (heroVideo) parkAtEnd(revealFloors);
  else revealFloors();
} else {
  skipButton.hidden = false;
  skipButton.addEventListener('click', () => parkAtEnd(rememberBuild));
  heroVideo.muted = true;
  const start = heroVideo.play();
  if (start) start.catch(() => parkAtEnd(rememberBuild));
  heroVideo.addEventListener('ended', rememberBuild);
  heroVideo.addEventListener('error', () => parkAtEnd(rememberBuild));
}
