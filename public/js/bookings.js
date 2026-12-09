const alertBox = document.querySelector('#page-alert');
const list = document.querySelector('#booking-list');

UI.requireUser('/bookings.html').then((user) => {
  if (!user) return;
  loadBookings();
  Live.connect(() => loadBookings());
});

function loadBookings() {
  list.replaceChildren(UI.loading('Loading trips', 'trip', 2));
  API.request('/api/bookings/my').then((bookings) => {
    list.replaceChildren();
    const upcoming = bookings.filter((booking) => booking.status === 'pending' || booking.status === 'confirmed');
    if (!upcoming.length) {
      const empty = UI.el('p', '');
      if (!bookings.length) {
        empty.textContent = 'No trips yet. When you book a room, it will show up here.';
      } else {
        const link = UI.el('a', '', 'history');
        link.href = '/history.html';
        empty.append(document.createTextNode('No upcoming stays. Finished stays are on '), link, document.createTextNode('.'));
      }
      list.append(empty);
      return;
    }
    upcoming.forEach((booking) => list.append(bookingCard(booking)));
  }).catch((err) => {
    list.replaceChildren();
    UI.showAlert(alertBox, err.message);
  });
}

function bookingCard(booking) {
  const card = UI.el('article', 'trip-card mb-3');
  const row = UI.el('div', 'trip');
  const photo = UI.el('div', 'trip-photo');
  const img = UI.el('img');
  img.alt = '';
  img.src = UI.photo(booking.roomType, null, booking.roomNumber);
  photo.append(img);
  const copy = UI.el('div', '');
  copy.append(UI.el('p', 'muted mb-1', 'StayEase'));
  copy.append(UI.el('h2', 'h5', `Room ${booking.roomNumber} · ${booking.roomType}`));
  copy.append(UI.el('p', 'mb-1', `${UI.formatDate(booking.checkIn)} – ${UI.formatDate(booking.checkOut)} · ${booking.guests} guests`));
  copy.append(UI.el('p', 'night-price', UI.money(booking.totalPrice)));
  row.append(photo, copy);
  card.append(row);
  const statusRow = UI.el('p', 'mb-2');
  statusRow.append(UI.status(booking.status));
  if (booking.payment) {
    statusRow.append(document.createTextNode(' '));
    statusRow.append(UI.status(booking.payment.status));
  }
  card.append(statusRow);
  if (['pending', 'confirmed'].includes(booking.status)) {
    card.append(UI.el('p', 'muted', UI.policyText(booking)));
  }

  const unpaid = booking.status === 'pending' && !booking.payment;
  const actions = UI.el('div', 'd-flex flex-wrap gap-2 mt-2');
  if (unpaid) {
    card.append(UI.el('p', 'muted', 'Pay within 30 minutes or the room is released.'));
    const pay = UI.el('button', 'btn btn-pine btn-sm', 'Pay now');
    pay.type = 'button';
    pay.addEventListener('click', async () => {
      UI.setBusy(pay, true, 'Opening checkout…');
      try {
        const session = await API.request(`/api/bookings/${booking.id}/payment`, {
          method: 'POST',
          body: JSON.stringify({}),
        });
        if (!session.url || !session.url.startsWith('https://checkout.stripe.com/')) {
          throw new Error('Payment could not be started. Try again.');
        }
        window.location.href = session.url;
      } catch (err) {
        UI.showAlert(alertBox, err.message);
        UI.setBusy(pay, false, 'Pay now');
      }
    });
    actions.append(pay);
  }

  const canChange = booking.status === 'pending' && !UI.within48Hours(booking.checkIn);
  if (canChange) {
    const form = UI.el('form', 'row g-2 mt-2');
    form.append(miniDate('edit-in', 'Check in', booking.checkIn));
    form.append(miniDate('edit-out', 'Check out', booking.checkOut));
    const guests = UI.el('input', 'form-control');
    guests.type = 'number';
    guests.min = '1';
    guests.max = String(booking.capacity);
    guests.required = true;
    guests.value = String(booking.guests);
    const guestsWrap = UI.el('div', 'col-md-2');
    guestsWrap.append(UI.el('label', 'form-label', 'Guests'), guests);
    form.append(guestsWrap);
    const save = UI.el('button', 'btn btn-outline-secondary btn-sm', 'Save dates');
    save.type = 'submit';
    const saveWrap = UI.el('div', 'col-md-2 d-flex align-items-end');
    saveWrap.append(save);
    form.append(saveWrap);
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const nextIn = form.querySelector('input[type="date"]').value;
      const nextOut = form.querySelectorAll('input[type="date"]')[1].value;
      const message = Validate.dates(nextIn, nextOut) || Validate.guests(guests.value);
      if (message) {
        UI.showAlert(alertBox, message);
        return;
      }
      UI.setBusy(save, true, 'Saving…');
      try {
        await API.request(`/api/bookings/${booking.id}`, {
          method: 'PUT',
          body: JSON.stringify({ checkIn: nextIn, checkOut: nextOut, guests: Number(guests.value) }),
        });
        UI.toast('Dates saved.');
        loadBookings();
      } catch (err) {
        UI.showAlert(alertBox, err.message);
        UI.setBusy(save, false, 'Save dates');
      }
    });
    card.append(form);
  }

  const canCancel = ['pending', 'confirmed'].includes(booking.status)
    && (unpaid || !UI.within48Hours(booking.checkIn));
  if (canCancel) {
    const cancel = UI.el('button', 'btn btn-outline-danger btn-sm', 'Cancel booking');
    cancel.type = 'button';
    cancel.addEventListener('click', () => {
      UI.askCancel(cancel, async () => {
        try {
          await API.request(`/api/bookings/${booking.id}`, { method: 'DELETE' });
          UI.toast('Cancelled successfully.');
          loadBookings();
        } catch (err) {
          UI.showAlert(alertBox, err.message);
          throw err;
        }
      });
    });
    actions.append(cancel);
  }
  if (actions.childNodes.length) card.append(actions);
  return card;
}

function miniDate(id, label, value) {
  const wrap = UI.el('div', 'col-md-4');
  const fieldLabel = UI.el('label', 'form-label', label);
  const input = UI.el('input', 'form-control');
  input.type = 'date';
  input.required = true;
  input.min = UI.today();
  input.value = value;
  wrap.append(fieldLabel, input);
  return wrap;
}
