document.body.classList.add('desk');

const rows = document.querySelector('#audit-rows');
const alertBox = document.querySelector('#page-alert');

UI.requireUser('/admin.html', 'admin').then((user) => {
  if (!user) return;
  document.querySelector('main').hidden = false;
  rows.replaceChildren(UI.loaderRow(4, 'Loading audit'));
  API.request('/api/audit-log').then((entries) => {
    rows.replaceChildren();
    if (!entries.length) {
      const row = document.createElement('tr');
      const cell = UI.el('td', '', 'No audit entries yet.');
      cell.colSpan = 4;
      row.append(cell);
      rows.append(row);
      return;
    }
    entries.forEach((entry) => {
      const row = document.createElement('tr');
      const when = UI.el('td', '', new Date(entry.createdAt).toLocaleString('en-GB'));
      const who = UI.el('td', '');
      who.append(UI.el('div', '', entry.user.name), UI.el('div', 'small text-secondary', entry.user.email));
      row.append(when, who);
      row.append(UI.el('td', '', entry.action));
      row.append(UI.el('td', '', `${entry.entity} ${entry.entityId == null ? '' : entry.entityId}`.trim()));
      rows.append(row);
    });
  }).catch((err) => UI.showAlert(alertBox, err.message));
});
