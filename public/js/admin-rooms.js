document.body.classList.add('desk');
const alertBox = document.querySelector('#page-alert');
const typeSelect = document.querySelector('#room-type-id');
const rows = document.querySelector('#room-rows');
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
  const actions = UI.el('td', 'text-nowrap');
  const edit = UI.el('button', 'btn btn-sm btn-outline-secondary me-2', 'Edit');
  edit.type = 'button';
  edit.addEventListener('click', () => openEdit(room));
  const remove = UI.el('button', 'btn btn-sm btn-outline-danger', 'Delete');
  remove.type = 'button';
  remove.addEventListener('click', () => {
    UI.confirm(`Delete room ${room.roomNumber}?`, `Room ${room.roomNumber} (${room.typeName}, floor ${room.floor}) will be removed. This cannot be undone.`, 'Yes, delete', async () => {
      await API.request(`/api/rooms/${room.id}`, { method: 'DELETE' });
      UI.toast(`Room ${room.roomNumber} deleted.`);
      load();
    });
  });
  actions.append(edit, remove);
  row.append(actions);
  return row;
}

function field(label, input) {
  const wrap = UI.el('div', 'mb-2');
  const text = UI.el('label', 'form-label', label);
  text.htmlFor = input.id;
  wrap.append(text, input);
  return wrap;
}

function openEdit(room) {
  const form = UI.el('form', '');
  form.noValidate = true;
  const number = UI.el('input', 'form-control');
  number.id = 'edit-number';
  number.value = room.roomNumber;
  number.required = true;
  const type = UI.el('select', 'form-select');
  type.id = 'edit-type';
  roomTypes.forEach((item) => {
    const option = UI.el('option', '', `${item.name} · ${UI.money(item.basePrice)}`);
    option.value = String(item.id);
    type.append(option);
  });
  type.value = String(room.roomTypeId);
  const floor = UI.el('input', 'form-control');
  floor.id = 'edit-floor';
  floor.type = 'number';
  floor.min = '0';
  floor.max = '200';
  floor.value = String(room.floor);
  const status = UI.el('select', 'form-select');
  status.id = 'edit-status';
  ['available', 'maintenance'].forEach((value) => {
    const option = UI.el('option', '', value);
    option.value = value;
    status.append(option);
  });
  status.value = room.status;
  const error = UI.el('div', '');
  form.append(field('Room number', number), field('Type', type), field('Floor', floor), field('Status', status), error);

  const cancel = UI.el('button', 'btn btn-outline-secondary', 'Cancel');
  cancel.type = 'button';
  const finish = UI.el('button', 'btn btn-pine', 'Finish');
  finish.type = 'button';
  const box = UI.dialog(`Edit room ${room.roomNumber}`, form, [cancel, finish]);
  cancel.addEventListener('click', () => box.close());
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    finish.click();
  });
  finish.addEventListener('click', async () => {
    const body = {
      roomNumber: number.value.trim(),
      roomTypeId: Number(type.value),
      floor: Number(floor.value),
      status: status.value,
    };
    if (!body.roomNumber || !body.roomTypeId || floor.value === '' || !Number.isInteger(body.floor)) {
      UI.showAlert(error, 'Enter a room number, type, and floor.');
      return;
    }
    UI.setBusy(finish, true, 'Saving…');
    cancel.disabled = true;
    try {
      await API.request(`/api/rooms/${room.id}`, { method: 'PUT', body: JSON.stringify(body) });
      box.close();
      UI.toast(`Room ${body.roomNumber} saved.`);
      load();
    } catch (err) {
      UI.showAlert(error, err.message);
      UI.setBusy(finish, false, 'Finish');
      cancel.disabled = false;
    }
  });
  number.focus();
}

document.querySelector('#room-clear').addEventListener('click', () => {
  document.querySelector('#room-form').reset();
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
    await API.request('/api/rooms', { method: 'POST', body: JSON.stringify(body) });
    event.target.reset();
    UI.showAlert(alertBox, 'Room added.', 'success');
    load();
  } catch (err) {
    UI.showAlert(alertBox, err.message);
  }
  UI.setBusy(button, false, 'Add room');
});
