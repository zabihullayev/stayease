const alertBox = document.querySelector('#page-alert');
const stays = document.querySelector('#stays');
const payments = document.querySelector('#payments');

const actionCopy = {
  create: 'Booked this stay',
  update: 'Changed the dates or guests',
  pay: 'Paid by card',
  cancel: 'Cancelled the stay',
  expire: 'The unpaid hold expired and the room was released',
  complete: 'The stay was completed',
  review: 'Saved a review',
};

UI.requireUser('/history.html').then((user) => {
  if (!user) return;
  loadHistory();
});

function loadHistory() {
  stays.replaceChildren(UI.loading('Loading history', 'trip', 2));
  payments.replaceChildren();
  API.request('/api/users/me/history').then((history) => {
    renderStays(history.stays, history.events);
    renderPayments(history.payments);
  }).catch((err) => {
    stays.replaceChildren();
    payments.replaceChildren();
    UI.showAlert(alertBox, err.message);
  });
}

function renderStays(list, events) {
  stays.replaceChildren();
  if (!list.length) {
    stays.append(UI.el('p', '', 'No stays yet. When you book a room, the record will show up here.'));
    return;
  }
  list.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).forEach((stay) => {
    stays.append(stayCard(stay, events));
  });
}

function stayCard(stay, events) {
  const card = UI.el('article', 'trip-card mb-3');
  const row = UI.el('div', 'trip');
  const photo = UI.el('div', 'trip-photo');
  const img = UI.el('img');
  img.alt = '';
  img.src = UI.photo(stay.roomType, null, stay.roomNumber);
  photo.append(img);
  const copy = UI.el('div', '');
  copy.append(UI.el('p', 'muted mb-1', 'StayEase'));
  copy.append(UI.el('h2', 'h5', `Room ${stay.roomNumber} · ${stay.roomType}`));
  copy.append(UI.el('p', 'mb-1', `${UI.formatDate(stay.checkIn)} – ${UI.formatDate(stay.checkOut)} · ${stay.guests} guests`));
  copy.append(UI.el('p', 'night-price', UI.money(stay.totalPrice)));
  row.append(photo, copy);
  card.append(row);
  const statusRow = UI.el('p', 'mb-0');
  statusRow.append(UI.status(stay.status));
  card.append(statusRow);
  card.append(timeline(stay, events));
  if (stay.review) {
    card.append(savedReview(stay.review));
  } else if (stay.status === 'completed') {
    card.append(rateStay(stay));
  }
  return card;
}

function rateStay(stay) {
  const wrap = UI.el('div', 'rate-stay');
  const open = UI.el('button', 'review-save', 'Rate stay');
  open.type = 'button';
  open.addEventListener('click', () => {
    open.remove();
    wrap.append(reviewForm(stay));
  });
  wrap.append(open);
  return wrap;
}

function savedReview(review) {
  const rating = Number(review.rating);
  const saved = UI.el('div', 'review-saved');
  const score = UI.el('p', 'review-score');
  score.append(UI.el('span', 'review-score-stars', '★'.repeat(rating)));
  score.append(document.createTextNode(` ${rating} of 5`));
  saved.append(score, UI.el('p', 'mb-0', review.comment));
  return saved;
}

function reviewForm(stay) {
  const form = UI.el('form', 'review-box');
  form.append(UI.el('p', 'review-kicker', 'How was the stay?'));
  let ratingValue = 5;
  const group = UI.el('div', 'stars');
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', 'Rating');
  const buttons = [1, 2, 3, 4, 5].map((value) => {
    const button = UI.el('button', 'star', '★');
    button.type = 'button';
    button.setAttribute('aria-label', value === 1 ? '1 star' : `${value} stars`);
    button.addEventListener('click', () => {
      ratingValue = value;
      paint(ratingValue);
    });
    button.addEventListener('mouseenter', () => paint(value));
    group.append(button);
    return button;
  });
  group.addEventListener('mouseleave', () => paint(ratingValue));
  const paint = (active) => {
    buttons.forEach((button, index) => {
      const on = index < active;
      button.classList.toggle('is-on', on);
      button.setAttribute('aria-pressed', String(index + 1 === ratingValue));
    });
  };
  paint(ratingValue);
  form.append(group);

  const comment = UI.el('textarea', 'form-control');
  comment.maxLength = 500;
  comment.required = true;
  comment.placeholder = 'Tell the next guest what the room was like.';
  const field = UI.el('label', 'review-field');
  field.append(UI.el('span', 'form-label', 'Comment'), comment);
  form.append(field);

  const count = UI.el('span', 'muted', '0 / 500');
  comment.addEventListener('input', () => {
    count.textContent = `${comment.value.length} / 500`;
  });
  const save = UI.el('button', 'review-save', 'Save review');
  save.type = 'submit';
  const foot = UI.el('div', 'review-foot');
  foot.append(count, save);
  form.append(foot);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = comment.value.trim();
    if (!text || text.length > 500) {
      UI.showAlert(alertBox, 'Enter a comment of 500 characters or less.');
      return;
    }
    UI.setBusy(save, true, 'Saving…');
    try {
      await API.request(`/api/bookings/${stay.id}/review`, {
        method: 'POST',
        body: JSON.stringify({ rating: ratingValue, comment: text }),
      });
      UI.toast('Review saved.');
      loadHistory();
    } catch (err) {
      UI.showAlert(alertBox, err.message);
      UI.setBusy(save, false, 'Save review');
    }
  });
  return form;
}

function timeline(stay, events) {
  const list = UI.el('ol', 'timeline');
  story(stay, events).forEach((line) => {
    const item = document.createElement('li');
    item.append(document.createElement('i'));
    const text = UI.el('div', '');
    text.append(UI.el('strong', '', line.label));
    if (line.at) text.append(UI.el('p', 'muted mb-0', formatWhen(line.at)));
    item.append(text);
    list.append(item);
  });
  return list;
}

function story(stay, events) {
  const own = events
    .filter((event) => event.entity === 'booking' && event.entityId === stay.id)
    .slice()
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  if (own.length) {
    const lines = own.map((event) => ({
      label: actionCopy[event.action] || 'Updated',
      at: event.createdAt,
    }));
    if (stay.payment && stay.payment.status === 'refunded' && !own.some((event) => event.action === 'cancel')) {
      lines.push({ label: 'Payment refunded', at: stay.payment.paidAt });
    }
    return lines;
  }
  const lines = [{ label: 'Booked this stay', at: stay.createdAt }];
  if (stay.payment) {
    lines.push({
      label: stay.payment.status === 'refunded' ? 'Payment refunded' : 'Paid by card',
      at: stay.payment.paidAt,
    });
  }
  if (stay.status === 'completed') lines.push({ label: 'The stay was completed' });
  if (stay.status === 'cancelled') lines.push({ label: 'Cancelled the stay' });
  if (stay.review) lines.push({ label: 'Saved a review' });
  return lines;
}

function renderPayments(list) {
  payments.replaceChildren();
  if (!list.length) {
    payments.append(UI.el('p', 'muted mb-0', 'No payments yet. A card payment appears here after you pay for a stay.'));
    return;
  }
  list.slice().sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt)).forEach((payment) => {
    const row = UI.el('div', 'history-pay');
    const copy = UI.el('div', '');
    copy.append(UI.el('strong', '', `Room ${payment.roomNumber} · ${payment.roomType}`));
    copy.append(UI.el('p', 'muted mb-0', `${UI.formatDate(payment.checkIn)} – ${UI.formatDate(payment.checkOut)} · ${formatWhen(payment.paidAt)}`));
    const amount = UI.el('div', '');
    amount.append(UI.el('strong', '', UI.money(payment.amount)));
    amount.append(document.createTextNode(' '));
    amount.append(UI.status(payment.status));
    row.append(copy, amount);
    payments.append(row);
  });
}

function formatWhen(value) {
  if (!value) return '';
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
