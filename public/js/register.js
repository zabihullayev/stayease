UI.mountHeader('/register.html');

const params = new URLSearchParams(window.location.search);
const nextLink = document.querySelector('a[href="/login.html"]');
if (params.get('next')) nextLink.href = `/login.html?next=${encodeURIComponent(params.get('next'))}`;

document.querySelector('#register-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const alertBox = document.querySelector('#page-alert');
  const button = document.querySelector('#submit-button');
  const name = document.querySelector('#name').value;
  const email = document.querySelector('#email').value;
  const password = document.querySelector('#password').value;
  const agreed = document.querySelector('#agree').checked;
  const message = Validate.name(name) || Validate.email(email) || Validate.password(password)
    || (agreed ? '' : 'Agree to the Terms and the Privacy Policy.');
  if (message) {
    UI.showAlert(alertBox, message);
    return;
  }
  UI.setBusy(button, true, 'Creating account…');
  try {
    const result = await API.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password, agreed }),
    });
    API.setSession(result.token);
    window.location.href = UI.safeNext(params.get('next'));
  } catch (err) {
    UI.showAlert(alertBox, err.message);
    UI.setBusy(button, false, 'Create account');
  }
});
