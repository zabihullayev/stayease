UI.mountHeader('/login.html');

const alertBox = document.querySelector('#page-alert');
const linkBox = document.querySelector('#reset-link');

document.querySelector('#forgot-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#submit-button');
  const email = document.querySelector('#email').value;
  const message = Validate.email(email);
  if (message) {
    UI.showAlert(alertBox, message);
    return;
  }
  UI.setBusy(button, true, 'Sending…');
  linkBox.replaceChildren();
  try {
    const result = await API.request('/api/auth/forgot', {
      method: 'POST',
      body: JSON.stringify({ email }),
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
