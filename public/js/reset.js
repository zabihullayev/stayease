UI.mountHeader('/login.html');

const params = new URLSearchParams(window.location.search);
const token = params.get('token') || '';
const alertBox = document.querySelector('#page-alert');

if (!/^[a-f0-9]{64}$/.test(token)) {
  UI.showAlert(alertBox, 'This reset link is invalid or has expired.');
  document.querySelector('#reset-form').hidden = true;
}

document.querySelector('#reset-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#submit-button');
  const password = document.querySelector('#password').value;
  const confirm = document.querySelector('#confirm').value;
  const message = Validate.password(password) || (password === confirm ? '' : 'The passwords do not match.');
  if (message) {
    UI.showAlert(alertBox, message);
    return;
  }
  UI.setBusy(button, true, 'Saving…');
  try {
    await API.request('/api/auth/reset', {
      method: 'POST',
      body: JSON.stringify({ token, password }),
    });
    window.location.href = '/login.html?reset=1';
  } catch (err) {
    UI.showAlert(alertBox, err.message);
    UI.setBusy(button, false, 'Save password');
  }
});
