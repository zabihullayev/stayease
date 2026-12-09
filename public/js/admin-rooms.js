document.body.classList.add('desk');
const alertBox = document.querySelector('#page-alert');
const typeSelect = document.querySelector('#room-type-id');
const rows = document.querySelector('#room-rows');
let editingId = null;
let roomTypes = [];

UI.requireUser('/admin-rooms.html', 'admin').then((user) => {
  if (!user) return;
  document.querySelector('main').hidden = false;
  load();
});

async function load() {
  rows.replaceChildren(UI.loaderRow(6, 'Loading rooms'));
  try {
    const [types, rooms] = await Promise.all([
      API.request('/api/room-types'),
      API.request('/api/rooms?includeUnavailable=true'),
    ]);
    roomTypes = types;
    typeSelect.replaceChildren();
    types.forEach((type) => {
      const option = UI.el('option', '', `${type.name} · ${UI.money(type.basePrice)}`);
      option.value = String(type.id);
      typeSelect.append(option);
    });
    rows.replaceChildren();
    rooms.forEach((room) => rows.append(roomRow(room)));
  } catch (err) {
    UI.showAlert(alertBox, err.message);
  }
}

function roomRow(room) {
  const row = document.createElement('tr');
  [room.roomNumber, room.typeName, String(room.floor), room.status, UI.money(room.basePrice)].forEach((value) => {
    row.append(UI.el('td', '', value));
  });
  const actions = UI.el('td', '');
  const edit = UI.el('button', 'btn btn-sm btn-outline-secondary me-2', 'Edit');
  edit.type = 'button';
  edit.addEventListener('click', () => {
    editingId = room.id;
    document.querySelector('#room-number').value = room.roomNumber;
    document.querySelector('#room-type-id').value = String(room.roomTypeId);
    document.querySelector('#room-floor').value = String(room.floor);
    document.querySelector('#room-status').value = room.status;
    document.querySelector('#room-button').textContent = 'Save room';
  });
  const remove = UI.el('button', 'btn btn-sm btn-outline-danger', 'Delete');
  remove.type = 'button';
  remove.addEventListener('click', async () => {
    try {
      await API.request(`/api/rooms/${room.id}`, { method: 'DELETE' });
      load();
    } catch (err) {
      UI.showAlert(alertBox, err.message);
    }
  });
  actions.append(edit, remove);
  row.append(actions);
  return row;
}

document.querySelector('#room-clear').addEventListener('click', () => {
  editingId = null;
  document.querySelector('#room-form').reset();
  document.querySelector('#room-button').textContent = 'Add room';
});

document.querySelector('#type-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#type-button');
  const name = document.querySelector('#type-name').value.trim();
  const description = document.querySelector('#type-description').value.trim();
  const basePrice = document.querySelector('#type-price').value;
  const capacity = document.querySelector('#type-capacity').value;
  if (!name || Number(basePrice) <= 0 || !/^\d+$/.test(capacity)) {
    UI.showAlert(alertBox, 'Enter a name, a price greater than 0, and a capacity.');
    return;
  }
  UI.setBusy(button, true, 'Saving…');
  try {
    await API.request('/api/room-types', {
      method: 'POST',
      body: JSON.stringify({ name, description, basePrice: Number(basePrice), capacity: Number(capacity) }),
    });
    event.target.reset();
    UI.showAlert(alertBox, 'Room type added.', 'success');
    load();
  } catch (err) {
    UI.showAlert(alertBox, err.message);
  }
  UI.setBusy(button, false, 'Add room type');
});

document.querySelector('#room-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#room-button');
  const body = {
    roomNumber: document.querySelector('#room-number').value.trim(),
    roomTypeId: Number(document.querySelector('#room-type-id').value),
    floor: Number(document.querySelector('#room-floor').value),
    status: document.querySelector('#room-status').value,
  };
  if (!body.roomNumber || !body.roomTypeId || !Number.isInteger(body.floor)) {
    UI.showAlert(alertBox, 'Enter a room number, type, and floor.');
    return;
  }
  UI.setBusy(button, true, 'Saving…');
  try {
    await API.request(editingId ? `/api/rooms/${editingId}` : '/api/rooms', {
      method: editingId ? 'PUT' : 'POST',
      body: JSON.stringify(body),
    });
    editingId = null;
    event.target.reset();
    button.textContent = 'Add room';
    UI.showAlert(alertBox, 'Room saved.', 'success');
    load();
  } catch (err) {
    UI.showAlert(alertBox, err.message);
    UI.setBusy(button, false, editingId ? 'Save room' : 'Add room');
  }
});
