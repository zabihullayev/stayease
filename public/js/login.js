UI.mountHeader('/login.html');

const params = new URLSearchParams(window.location.search);
const alertBox = document.querySelector('#page-alert');
if (params.get('reset') === '1') {
  UI.showAlert(alertBox, 'Password updated. Sign in with the new password.', 'success');
}
const nextLink = document.querySelector('a[href="/register.html"]');
if (params.get('next')) nextLink.href = `/register.html?next=${encodeURIComponent(params.get('next'))}`;

document.querySelector('#login-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const alertBox = document.querySelector('#page-alert');
  const button = document.querySelector('#submit-button');
  const email = document.querySelector('#email').value;
  const password = document.querySelector('#password').value;
  const message = Validate.email(email) || (password ? '' : 'Enter your password.');
  if (message) {
    UI.showAlert(alertBox, message);
    return;
  }
  UI.setBusy(button, true, 'Signing in…');
  try {
    const result = await API.request('/api/auth/login', {
      method: 'POST',
      allow401: true,
      body: JSON.stringify({ email, password }),
    });
    API.setSession(result.token);
    window.location.href = UI.safeNext(params.get('next'));
  } catch (err) {
    UI.showAlert(alertBox, err.message);
    UI.setBusy(button, false, 'Sign in');
  }
});
