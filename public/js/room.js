UI.mountHeader('/rooms.html');

const params = new URLSearchParams(window.location.search);
const roomId = params.get('id') || '';
const alertBox = document.querySelector('#page-alert');
const roomNode = document.querySelector('#room');
roomNode.replaceChildren(UI.loading('Loading room', 'room', 1));

if (!/^\d+$/.test(roomId)) {
  roomNode.replaceChildren(UI.el('p', '', 'Choose a room from the search results.'));
} else {
  API.request(`/api/rooms/${roomId}`).then((room) => {
    document.title = `Room ${room.roomNumber} · StayEase`;
    roomNode.replaceChildren();
    roomNode.append(UI.el('h1', 'h3 mb-0 mt-3', `Room ${room.roomNumber}`));
    const subtitle = `${room.typeName} · StayEase · floor ${room.floor}`;
    const rating = Number(room.reviewCount) > 0 ? ` · ★ ${UI.ratingLabel(room.averageRating)}` : '';
    roomNode.append(UI.el('p', 'muted', subtitle + rating));

    const mosaic = UI.el('div', 'mosaic');
    const shots = UI.photos(room.typeName);
    const primary = UI.photo(room.typeName, room.imageUrl, room.roomNumber);
    [primary].concat(shots).slice(0, 5).forEach((src) => {
      const img = UI.el('img');
      img.alt = '';
      img.src = src;
      mosaic.append(img);
    });
    roomNode.append(mosaic);

    const layout = UI.el('div', 'detail-layout');
    const story = UI.el('div', '');
    story.append(UI.el('h2', 'h4', `Room hosted at StayEase`));
    story.append(UI.el('p', '', `Up to ${room.capacity} guests`));
    story.append(UI.status(room.status));
    story.append(UI.el('p', 'mt-3', room.description || 'A quiet room in the house, ready when you are.'));
    story.append(UI.el('h2', 'h5 mt-4', 'What this place offers'));
    const amenities = UI.el('div', 'amenity-list');
    const names = room.amenities.length ? room.amenities : [];
    if (!names.length) {
      amenities.append(UI.el('p', 'mb-0', 'No amenities listed'));
    }
    names.forEach((name) => {
      const item = UI.el('p', 'amenity mb-0');
      item.append(UI.amenityIcon(name), UI.el('span', '', name));
      amenities.append(item);
    });
    story.append(amenities);
    if (Number(room.reviewCount) > 0) {
      const reviewBox = UI.el('div', 'mt-4');
      reviewBox.append(UI.el('h2', 'h5', 'Reviews'));
      story.append(reviewBox);
      API.request(`/api/rooms/${room.id}/reviews`).then((reviews) => {
        reviews.forEach((review) => {
          const item = UI.el('div', 'arrival');
          const copy = UI.el('div', '');
          copy.append(UI.el('strong', '', `${review.guestName} · ★ ${review.rating}`));
          copy.append(UI.el('p', 'mb-0', review.comment));
          item.append(copy);
          reviewBox.append(item);
        });
      }).catch(() => {
        reviewBox.append(UI.el('p', 'muted', 'Reviews could not be loaded.'));
      });
    }

    const reserve = UI.el('form', 'reserve');
    const price = UI.el('p', 'reserve-price');
    price.append(UI.el('strong', '', UI.money(room.basePrice)), UI.el('span', '', ' night'));
    reserve.append(price);
    reserve.append(dateField('check-in', 'Check in', params.get('checkIn') || UI.addDays(UI.today(), 1)));
    reserve.append(dateField('check-out', 'Check out', params.get('checkOut') || UI.addDays(UI.today(), 3)));
    const guests = UI.el('input');
    guests.id = 'guests';
    guests.type = 'number';
    guests.min = '1';
    guests.max = String(room.capacity);
    guests.value = String(Math.min(Number(params.get('guests')) || 1, room.capacity));
    guests.hidden = true;
    const stepper = UI.el('div', 'stepper');
    const minus = UI.el('button', 'step', '−');
    const plus = UI.el('button', 'step', '+');
    minus.type = 'button';
    plus.type = 'button';
    const guestCount = UI.el('span', '', `${guests.value} guests`);
    const changeGuests = (delta) => {
      const next = Math.min(room.capacity, Math.max(1, Number(guests.value) + delta));
      guests.value = String(next);
      guestCount.textContent = `${next} guests`;
      paintTotal();
    };
    minus.addEventListener('click', () => changeGuests(-1));
    plus.addEventListener('click', () => changeGuests(1));
    stepper.append(UI.el('span', '', 'Guests'), minus, guestCount, plus);
    reserve.append(guests, stepper);
    const button = UI.el('button', 'reserve-btn', room.status === 'available' ? 'Reserve' : 'Unavailable');
    button.type = 'submit';
    button.disabled = room.status !== 'available';
    reserve.append(button);
    const lines = UI.el('div', 'price-lines');
    const stayLine = UI.el('div');
    const totalLine = UI.el('div', 'total');
    lines.append(stayLine, totalLine);
    reserve.append(lines);
    reserve.append(UI.el('p', 'muted mt-2', 'You will not be charged yet. The total is nights times the nightly price.'));
    reserve.append(UI.el('p', 'muted', UI.policyText()));
    const formAlert = UI.el('div', 'mt-2');
    reserve.append(formAlert);
    const paintTotal = () => {
      const checkIn = reserve.querySelector('#check-in').value;
      const checkOut = reserve.querySelector('#check-out').value;
      const nights = checkIn && checkOut ? UI.nights(checkIn, checkOut) : 0;
      const total = nights > 0 ? nights * Number(room.basePrice) : 0;
      stayLine.replaceChildren(UI.el('span', '', `${UI.money(room.basePrice)} x ${nights} nights`), UI.el('span', '', UI.money(total)));
      totalLine.replaceChildren(UI.el('span', '', 'Total'), UI.el('span', '', UI.money(total)));
    };
    reserve.querySelector('#check-in').addEventListener('change', paintTotal);
    reserve.querySelector('#check-out').addEventListener('change', paintTotal);
    UI.attachDatePicker(reserve.querySelector('#check-in'), reserve.querySelector('#check-out'));
    paintTotal();
    reserve.addEventListener('submit', (event) => {
      event.preventDefault();
      const checkIn = reserve.querySelector('#check-in').value;
      const checkOut = reserve.querySelector('#check-out').value;
      const message = Validate.dates(checkIn, checkOut) || Validate.guests(guests.value);
      if (Number(guests.value) > room.capacity) {
        UI.showAlert(formAlert, 'This room cannot hold that many guests.');
        return;
      }
      if (message) {
        UI.showAlert(formAlert, message);
        return;
      }
      const next = new URLSearchParams({
        roomId: String(room.id),
        checkIn,
        checkOut,
        guests: guests.value,
      });
      window.location.href = `/book.html?${next.toString()}`;
    });
    layout.append(story, reserve);
    roomNode.append(layout);
  }).catch((err) => {
    roomNode.replaceChildren();
    UI.showAlert(alertBox, err.message);
  });
}

Live.connect((stay) => {
  if (String(stay.roomId) !== String(roomId)) return;
  const checkIn = document.querySelector('#check-in');
  const checkOut = document.querySelector('#check-out');
  const button = document.querySelector('.reserve-btn');
  if (!checkIn || !checkOut || !button) return;
  const overlaps = Live.overlaps(stay, checkIn.value, checkOut.value);
  if (overlaps && ['pending', 'confirmed'].includes(stay.status)) {
    button.disabled = true;
    button.textContent = 'Unavailable';
    UI.showAlert(alertBox, 'This room was just reserved for those dates.');
    return;
  }
  if (overlaps && stay.status === 'cancelled' && button.disabled) {
    button.disabled = false;
    button.textContent = 'Reserve';
    UI.showAlert(alertBox, '');
  }
});

function dateField(id, label, value) {
  const wrap = UI.el('label', 'soft-field d-block mb-2');
  wrap.append(UI.el('span', 'need', label));
  const input = UI.el('input');
  input.id = id;
  input.type = 'date';
  input.required = true;
  input.min = UI.today();
  input.value = value;
  wrap.append(input);
  return wrap;
}
