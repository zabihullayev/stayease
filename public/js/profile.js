const alertBox = document.querySelector('#page-alert');
const account = document.querySelector('#account');
const stats = document.querySelector('#stats');
const activity = document.querySelector('#activity');
const linkBox = document.querySelector('#reset-link');
let accountEmail = '';

const accountCopy = {
  register: 'Account created',
  login: 'Signed in',
  update: 'Profile saved',
  forgot_password: 'Asked to reset the password',
  reset_password: 'Password reset',
  change_password: 'Password changed',
};

UI.requireUser('/profile.html').then((user) => {
  if (!user) return;
  accountEmail = user.email;
  document.querySelector('#name').value = user.name;
  document.querySelector('#email').value = user.email;
  if (user.role === 'guest') document.querySelector('#delete-account').hidden = false;
  renderAccount(user);
  loadAccount();
});

const emailInput = document.querySelector('#email');
const emailPasswordGroup = document.querySelector('#email-password-group');
const emailPasswordInput = document.querySelector('#email-password');

function emailChanged() {
  return emailInput.value.trim().toLowerCase() !== accountEmail.toLowerCase();
}

emailInput.addEventListener('input', () => {
  emailPasswordGroup.hidden = !emailChanged();
});

document.querySelector('#profile-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#profile-button');
  const name = document.querySelector('#name').value;
  const email = document.querySelector('#email').value;
  const changingEmail = emailChanged();
  const currentPassword = emailPasswordInput.value;
  const message = Validate.name(name) || Validate.email(email)
    || (changingEmail && !currentPassword ? 'Enter your current password to change your email.' : '');
  if (message) {
    UI.showAlert(alertBox, message);
    return;
  }
  UI.setBusy(button, true, 'Saving…');
  try {
    const body = changingEmail ? { name, email, currentPassword } : { name, email };
    await API.request('/api/users/me', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
    emailPasswordInput.value = '';
    emailPasswordGroup.hidden = true;
    UI.showAlert(alertBox, 'Profile saved.', 'success');
    const saved = await API.request('/api/users/me');
    accountEmail = saved.email;
    renderAccount(saved);
    loadAccount();
    UI.mountHeader('/profile.html');
  } catch (err) {
    UI.showAlert(alertBox, err.message);
  }
  UI.setBusy(button, false, 'Save profile');
});

document.querySelector('#password-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#password-button');
  const currentPassword = document.querySelector('#current-password').value;
  const newPassword = document.querySelector('#new-password').value;
  const message = (currentPassword ? '' : 'Enter your current password.') || Validate.password(newPassword);
  if (message) {
    UI.showAlert(alertBox, message);
    return;
  }
  UI.setBusy(button, true, 'Updating…');
  try {
    const result = await API.request('/api/users/me/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (result && result.token) {
      API.setSession(result.token);
    }
    document.querySelector('#password-form').reset();
    UI.showAlert(alertBox, 'Password changed. Other signed-in devices have been signed out.', 'success');
    loadAccount();
  } catch (err) {
    UI.showAlert(alertBox, err.message);
  }
  UI.setBusy(button, false, 'Change password');
});

document.querySelector('#forgot-button').addEventListener('click', async () => {
  const button = document.querySelector('#forgot-button');
  if (!accountEmail) return;
  UI.setBusy(button, true, 'Sending…');
  linkBox.replaceChildren();
  try {
    const result = await API.request('/api/auth/forgot', {
      method: 'POST',
      body: JSON.stringify({ email: accountEmail }),
    });
    UI.showAlert(alertBox, result.message, 'success');
    if (result.resetUrl && result.resetUrl.startsWith('/reset.html?token=')) {
      const note = UI.el('p', 'mb-2', 'This copy does not send email, so the reset link is shown here.');
      const link = UI.el('a', '', 'Reset your password');
      link.href = result.resetUrl;
      linkBox.append(note, link);
    }
  } catch (err) {
    UI.showAlert(alertBox, err.message);
  }
  UI.setBusy(button, false, 'Send reset link');
});

document.querySelector('#delete-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const password = document.querySelector('#delete-password').value;
  if (!password) {
    UI.showAlert(alertBox, 'Enter your password.');
    return;
  }
  document.querySelector('#delete-confirm').hidden = false;
});

document.querySelector('#delete-confirm-button').addEventListener('click', async () => {
  const button = document.querySelector('#delete-confirm-button');
  const password = document.querySelector('#delete-password').value;
  if (!password) {
    UI.showAlert(alertBox, 'Enter your password.');
    return;
  }
  UI.setBusy(button, true, 'Deleting…');
  try {
    await API.request('/api/users/me', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    });
    API.clearSession();
    window.location.href = '/';
  } catch (err) {
    UI.showAlert(alertBox, err.message);
    UI.setBusy(button, false, 'Yes, delete my profile');
  }
});

function renderAccount(user) {
  account.replaceChildren();
  const head = UI.el('div', 'account-head');
  head.append(UI.el('span', 'avatar', user.name.slice(0, 1).toUpperCase()));
  const copy = UI.el('div', '');
  copy.append(UI.el('h2', 'h4 mb-1', user.name));
  copy.append(UI.el('p', 'muted mb-0', user.email));
  copy.append(UI.el('p', 'muted mb-0', `Member since ${UI.formatDate(user.createdAt.slice(0, 10))}`));
  head.append(copy);
  account.append(head);
}

function loadAccount() {
  stats.replaceChildren(UI.loading('Loading account', 'stat', 4));
  activity.replaceChildren();
  API.request('/api/users/me/history').then((history) => {
    renderStats(history.stays, history.payments);
    renderActivity(history.events);
  }).catch((err) => {
    stats.replaceChildren();
    UI.showAlert(alertBox, err.message);
  });
}

function renderStats(stays, payments) {
  const today = UI.today();
  const upcoming = stays.filter((stay) => ['pending', 'confirmed'].includes(stay.status) && stay.checkOut > today).length;
  const paid = payments.filter((payment) => payment.status === 'paid').reduce((sum, payment) => sum + Number(payment.amount), 0);
  const refunded = payments.filter((payment) => payment.status === 'refunded').length;
  stats.replaceChildren();
  [
    ['Stays', String(stays.length)],
    ['Upcoming', String(upcoming)],
    ['Paid', UI.money(paid)],
    ['Refunds', String(refunded)],
  ].forEach(([label, value]) => {
    const card = UI.el('article', 'stat-card');
    card.append(UI.el('span', '', label), UI.el('strong', '', value));
    stats.append(card);
  });
}

function renderActivity(events) {
  const rows = events.filter((event) => event.entity === 'user').slice(0, 6);
  activity.replaceChildren();
  if (!rows.length) {
    activity.append(UI.el('p', 'muted mb-0', 'No account activity yet.'));
    return;
  }
  const list = UI.el('ol', 'timeline');
  rows.forEach((event) => {
    const item = document.createElement('li');
    item.append(document.createElement('i'));
    const text = UI.el('div', '');
    text.append(UI.el('strong', '', accountCopy[event.action] || 'Account updated'));
    text.append(UI.el('p', 'muted mb-0', formatWhen(event.createdAt)));
    item.append(text);
    list.append(item);
  });
  activity.append(list);
}

function formatWhen(value) {
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
