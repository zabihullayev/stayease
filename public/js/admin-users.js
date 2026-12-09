document.body.classList.add('desk');
const rows = document.querySelector('#user-rows');
const alertBox = document.querySelector('#page-alert');

UI.requireUser('/admin-users.html', 'admin').then((user) => {
  if (!user) return;
  document.querySelector('main').hidden = false;
  rows.replaceChildren(UI.loaderRow(4, 'Loading guests'));
  API.request('/api/users').then((users) => {
    rows.replaceChildren();
    users.forEach((account) => {
      const row = document.createElement('tr');
      const joined = new Date(account.createdAt).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      [account.name, account.email, account.role, joined].forEach((value) => {
        row.append(UI.el('td', '', value));
      });
      rows.append(row);
    });
  }).catch((err) => UI.showAlert(alertBox, err.message));
});
