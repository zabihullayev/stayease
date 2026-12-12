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
  rows.replaceChildren(UI.loaderRow(7, 'Loading rooms'));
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

const MAX_SOURCE_BYTES = 15 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;

// Shrinks the chosen picture in the browser (longest side 1600px, JPEG) so
// phone photos of several MB upload quickly and fit the 2 MB server limit.
async function preparePhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP picture.');
  }
  if (file.size > MAX_SOURCE_BYTES) {
    throw new Error('That picture is too large. Choose one under 15 MB.');
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch (err) {
    throw new Error('That file could not be read as a picture.');
  }
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.7, 0.55]) {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    if (blob && blob.size <= MAX_UPLOAD_BYTES) return blob;
  }
  throw new Error('That picture is still too large after resizing.');
}

function uploadPhoto(roomId, blob) {
  return API.request(`/api/rooms/${roomId}/image`, { method: 'PUT', body: blob, contentType: 'image/jpeg' });
}

// Shows the chosen file in an <img> before it is uploaded.
function bindPreview(input, img) {
  input.addEventListener('change', () => {
    if (img.dataset.url) URL.revokeObjectURL(img.dataset.url);
    const file = input.files[0];
    if (!file) {
      img.hidden = true;
      return;
    }
    img.dataset.url = URL.createObjectURL(file);
    img.src = img.dataset.url;
    img.hidden = false;
  });
}

bindPreview(document.querySelector('#room-photo'), document.querySelector('#room-photo-preview'));

function roomRow(room) {
  const row = document.createElement('tr');
  const photoCell = UI.el('td', '');
  const thumb = UI.el('img', 'room-thumb');
  thumb.src = UI.photo(room.typeName, room.imageUrl, room.roomNumber);
  thumb.alt = `Room ${room.roomNumber}`;
  thumb.loading = 'lazy';
  photoCell.append(thumb);
  row.append(photoCell);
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
  const photo = UI.el('input', 'form-control');
  photo.id = 'edit-photo';
  photo.type = 'file';
  photo.accept = 'image/jpeg,image/png,image/webp';
  const preview = UI.el('img', 'room-photo-preview mt-2');
  preview.alt = `Picture of room ${room.roomNumber}`;
  preview.src = UI.photo(room.typeName, room.imageUrl, room.roomNumber);
  bindPreview(photo, preview);
  photo.addEventListener('change', () => {
    if (!photo.files[0]) {
      preview.src = UI.photo(room.typeName, room.imageUrl, room.roomNumber);
      preview.hidden = false;
    }
  });
  const photoField = field(room.hasUpload ? 'Replace picture' : 'Picture', photo);
  photoField.append(preview);
  let removePhoto = null;
  if (room.hasUpload) {
    const check = UI.el('div', 'form-check mt-2');
    removePhoto = UI.el('input', 'form-check-input');
    removePhoto.type = 'checkbox';
    removePhoto.id = 'edit-remove-photo';
    const checkLabel = UI.el('label', 'form-check-label', 'Remove the uploaded picture');
    checkLabel.htmlFor = removePhoto.id;
    check.append(removePhoto, checkLabel);
    photoField.append(check);
  }
  const error = UI.el('div', '');
  form.append(field('Room number', number), field('Type', type), field('Floor', floor), field('Status', status), photoField, error);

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
      const blob = photo.files[0] ? await preparePhoto(photo.files[0]) : null;
      await API.request(`/api/rooms/${room.id}`, { method: 'PUT', body: JSON.stringify(body) });
      if (blob) {
        await uploadPhoto(room.id, blob);
      } else if (removePhoto && removePhoto.checked) {
        await API.request(`/api/rooms/${room.id}/image`, { method: 'DELETE' });
      }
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
  document.querySelector('#room-photo-preview').hidden = true;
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
  const photoInput = document.querySelector('#room-photo');
  UI.setBusy(button, true, 'Saving…');
  try {
    const blob = photoInput.files[0] ? await preparePhoto(photoInput.files[0]) : null;
    const room = await API.request('/api/rooms', { method: 'POST', body: JSON.stringify(body) });
    let message = 'Room added.';
    if (blob) {
      try {
        await uploadPhoto(room.id, blob);
      } catch (err) {
        message = `Room added, but the picture was not saved: ${err.message} Use Edit to try again.`;
      }
    }
    event.target.reset();
    document.querySelector('#room-photo-preview').hidden = true;
    UI.showAlert(alertBox, message, message === 'Room added.' ? 'success' : 'warning');
    load();
  } catch (err) {
    UI.showAlert(alertBox, err.message);
  }
  UI.setBusy(button, false, 'Add room');
});
