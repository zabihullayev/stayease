UI.mountHeader('/');

const params = new URLSearchParams(window.location.search);
const results = document.querySelector('#results');
const alertBox = document.querySelector('#page-alert');
const categories = document.querySelector('#categories');
const amenities = document.querySelector('#amenities');
const checkIn = document.querySelector('#check-in');
const checkOut = document.querySelector('#check-out');
const guests = document.querySelector('#guests');
const today = UI.today();
checkIn.min = today;
checkOut.min = UI.addDays(today, 1);
checkIn.value = params.get('checkIn') || '';
checkOut.value = params.get('checkOut') || '';
guests.value = params.get('guests') || '2';
checkIn.addEventListener('change', () => {
  if (checkOut.value && checkOut.value <= checkIn.value) checkOut.value = UI.addDays(checkIn.value, 1);
  if (checkIn.value) checkOut.min = UI.addDays(checkIn.value, 1);
});
UI.attachDatePicker(checkIn, checkOut);
let selectedType = params.get('type') || '';
let selectedAmenities = params.getAll('amenity').filter(Boolean);

function searchQuery() {
  const query = new URLSearchParams();
  if (checkIn.value && checkOut.value) {
    query.set('checkIn', checkIn.value);
    query.set('checkOut', checkOut.value);
  }
  if (guests.value) query.set('guests', guests.value);
  if (selectedType) query.set('type', selectedType);
  selectedAmenities.forEach((name) => query.append('amenity', name));
  return query;
}

function fieldError() {
  const dateMessage = (checkIn.value || checkOut.value)
    ? Validate.dates(checkIn.value, checkOut.value)
    : '';
  return dateMessage || Validate.guests(guests.value);
}

document.querySelector('#search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const message = fieldError();
  if (message) {
    UI.showAlert(alertBox, message);
    return;
  }
  loadRooms();
});

function loadRooms() {
  const query = searchQuery();
  const qs = query.toString();
  history.replaceState(null, '', qs ? `/rooms.html?${qs}` : '/rooms.html');
  results.replaceChildren(UI.loading('Loading rooms', 'listing', 6));
  UI.showAlert(alertBox, '');
  API.request(`/api/rooms${qs ? `?${qs}` : ''}`).then((rooms) => {
    results.replaceChildren();
    const title = document.querySelector('#results-title');
    if (title) title.textContent = `${rooms.length} stay${rooms.length === 1 ? '' : 's'} in StayEase`;
    if (!rooms.length) {
      results.append(UI.el('p', '', 'No rooms match that search.'));
      return;
    }
    rooms.forEach((room) => {
      const next = new URLSearchParams({ id: String(room.id) });
      if (checkIn.value && checkOut.value) {
        next.set('checkIn', checkIn.value);
        next.set('checkOut', checkOut.value);
        next.set('guests', guests.value || '1');
      }
      results.append(UI.listingCard(room, `/room.html?${next.toString()}`));
    });
  }).catch((err) => {
    results.replaceChildren();
    UI.showAlert(alertBox, err.message);
  });
}

function renderFilters(types) {
  const typeNames = ['All'].concat(types.map((type) => type.name));
  const amenityNames = [...new Set(types.flatMap((type) => type.amenities))].sort();
  categories.replaceChildren();
  typeNames.forEach((name) => {
    const on = selectedType ? name === selectedType : name === 'All';
    const button = UI.el('button', on ? 'cat active' : 'cat', name);
    button.type = 'button';
    button.addEventListener('click', () => {
      selectedType = name === 'All' ? '' : name;
      renderFilters(types);
      loadRooms();
    });
    categories.append(button);
  });
  amenities.replaceChildren();
  const any = UI.el('button', selectedAmenities.length ? 'cat' : 'cat active', 'Any feature');
  any.type = 'button';
  any.addEventListener('click', () => {
    selectedAmenities = [];
    renderFilters(types);
    loadRooms();
  });
  amenities.append(any);
  amenityNames.forEach((name) => {
    const on = selectedAmenities.includes(name);
    const button = UI.el('button', on ? 'cat active' : 'cat');
    button.type = 'button';
    button.append(UI.amenityIcon(name), UI.el('span', '', name));
    button.addEventListener('click', () => {
      selectedAmenities = on
        ? selectedAmenities.filter((item) => item !== name)
        : selectedAmenities.concat(name);
      renderFilters(types);
      loadRooms();
    });
    amenities.append(button);
  });
}

Live.connect(() => {
  if (!fieldError()) loadRooms();
});

results.replaceChildren(UI.loading('Loading rooms', 'listing', 6));
API.request('/api/room-types').then((types) => {
  renderFilters(types);
  const message = fieldError();
  if (message) {
    results.replaceChildren();
    UI.showAlert(alertBox, message);
    return;
  }
  loadRooms();
}).catch((err) => {
  results.replaceChildren();
  UI.showAlert(alertBox, err.message);
});
