const UI = {
  el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  },

  today() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
  },

  addDays(iso, days) {
    const [year, month, day] = iso.split('-').map(Number);
    const date = new Date(year, month - 1, day);
    date.setDate(date.getDate() + days);
    const nextMonth = String(date.getMonth() + 1).padStart(2, '0');
    const nextDay = String(date.getDate()).padStart(2, '0');
    return `${date.getFullYear()}-${nextMonth}-${nextDay}`;
  },

  nights(checkIn, checkOut) {
    const start = new Date(`${checkIn}T00:00:00`);
    const end = new Date(`${checkOut}T00:00:00`);
    return Math.round((end - start) / 86400000);
  },

  within48Hours(checkIn) {
    const start = new Date(`${checkIn}T00:00:00`);
    return start.getTime() - Date.now() <= 48 * 60 * 60 * 1000;
  },

  money(value) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(Number(value));
  },

  ratingLabel(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return '';
    return Number.isInteger(number) ? String(number) : number.toFixed(1);
  },

  policyText(booking) {
    if (!booking || !booking.checkIn) {
      return 'An unpaid reservation can be changed until 48 hours before check-in, and cancelled until it is paid. A paid stay can be cancelled until 48 hours before check-in. Dates on a paid stay cannot be changed.';
    }
    const closed = this.within48Hours(booking.checkIn);
    const unpaid = booking.status === 'pending' && !booking.payment;
    if (unpaid && closed) {
      return 'You can still cancel this unpaid reservation. Date changes are closed within 48 hours of check-in.';
    }
    if (unpaid) {
      return 'You can change the dates or cancel this unpaid reservation until it is paid.';
    }
    if (closed) {
      return 'Cancellation of this paid stay is closed within 48 hours of check-in.';
    }
    return 'You can cancel this paid stay until 48 hours before check-in. The dates cannot be changed.';
  },

  attachDatePicker(checkIn, checkOut) {
    if (!this.datePickerBound) {
      this.datePickerBound = true;
      document.addEventListener('click', (event) => {
        const pop = document.querySelector('.date-pop');
        if (!pop || pop.contains(event.target) || event.target.closest('.date-trigger')) return;
        pop.remove();
      });
      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
          const pop = document.querySelector('.date-pop');
          if (pop) pop.remove();
        }
      });
    }
    [checkIn, checkOut].forEach((input) => {
      input.classList.add('date-native');
      input.required = false;
      input.tabIndex = -1;
      const trigger = this.el('button', 'date-trigger', input.value ? this.formatDate(input.value) : 'Add date');
      trigger.type = 'button';
      trigger.setAttribute('aria-haspopup', 'dialog');
      input.insertAdjacentElement('afterend', trigger);
      const label = input.closest('label');
      if (label) {
        label.addEventListener('click', (event) => event.preventDefault());
      }
      trigger.addEventListener('click', (event) => {
        event.preventDefault();
        this.openDatePicker(checkIn, checkOut, trigger);
      });
      input.addEventListener('change', () => {
        trigger.textContent = input.value ? this.formatDate(input.value) : 'Add date';
      });
    });
  },

  openDatePicker(checkIn, checkOut, trigger) {
    const existing = document.querySelector('.date-pop');
    if (existing) existing.remove();
    const view = new Date();
    const start = checkIn.value || this.today();
    const [year, month] = start.split('-').map(Number);
    view.setFullYear(year, month - 1, 1);
    const pop = this.el('div', 'date-pop');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Choose dates');
    const months = this.el('div', 'date-months');
    const foot = this.el('div', 'date-foot');
    const clear = this.el('button', 'date-link', 'Clear');
    const today = this.el('button', 'date-link', 'Today');
    clear.type = 'button';
    today.type = 'button';
    foot.append(clear, today);
    pop.append(months, foot);
    document.body.append(pop);

    const choose = (iso) => {
      if (iso < this.today()) return;
      if (!checkIn.value || checkOut.value || iso <= checkIn.value) {
        checkIn.value = iso;
        checkOut.value = '';
        checkIn.dispatchEvent(new Event('change', { bubbles: true }));
        checkOut.dispatchEvent(new Event('change', { bubbles: true }));
        draw();
        return;
      }
      checkOut.value = iso;
      checkOut.dispatchEvent(new Event('change', { bubbles: true }));
      pop.remove();
    };
    clear.addEventListener('click', (event) => {
      event.stopPropagation();
      checkIn.value = '';
      checkOut.value = '';
      checkIn.dispatchEvent(new Event('change', { bubbles: true }));
      checkOut.dispatchEvent(new Event('change', { bubbles: true }));
      draw();
    });
    today.addEventListener('click', (event) => {
      event.stopPropagation();
      choose(this.today());
    });

    const draw = () => {
      months.replaceChildren();
      const count = window.innerWidth < 720 ? 1 : 2;
      for (let offset = 0; offset < count; offset += 1) {
        const shown = new Date(view.getFullYear(), view.getMonth() + offset, 1);
        months.append(this.dateMonth(shown, offset, count, checkIn.value, checkOut.value, choose, () => {
          view.setMonth(view.getMonth() - 1);
          draw();
        }, () => {
          view.setMonth(view.getMonth() + 1);
          draw();
        }));
      }
      const rect = trigger.getBoundingClientRect();
      const width = pop.offsetWidth;
      const tab = document.querySelector('.tabbar');
      const tabH = tab && getComputedStyle(tab).display !== 'none' ? tab.offsetHeight : 0;
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
      const top = Math.max(12, Math.min(rect.bottom + 10, window.innerHeight - pop.offsetHeight - tabH - 12));
      pop.style.top = `${top}px`;
      pop.style.left = `${left}px`;
    };
    draw();
  },

  dateMonth(shown, offset, count, checkIn, checkOut, choose, prev, next) {
    const year = shown.getFullYear();
    const month = shown.getMonth();
    const section = this.el('section', 'date-month');
    const head = this.el('div', 'date-month-head');
    if (offset === 0) {
      const back = this.el('button', 'date-nav', '‹');
      back.type = 'button';
      back.setAttribute('aria-label', 'Previous month');
      back.addEventListener('click', (event) => {
        event.stopPropagation();
        prev();
      });
      head.append(back);
    } else head.append(this.el('span', ''));
    head.append(this.el('strong', '', shown.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })));
    if (offset === count - 1) {
      const forward = this.el('button', 'date-nav', '›');
      forward.type = 'button';
      forward.setAttribute('aria-label', 'Next month');
      forward.addEventListener('click', (event) => {
        event.stopPropagation();
        next();
      });
      head.append(forward);
    } else head.append(this.el('span', ''));
    const week = this.el('div', 'date-week');
    ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((day) => week.append(this.el('span', '', day)));
    const grid = this.el('div', 'date-grid');
    const first = new Date(year, month, 1);
    const pad = (first.getDay() + 6) % 7;
    const days = new Date(year, month + 1, 0).getDate();
    for (let index = 0; index < pad; index += 1) grid.append(this.el('span', 'date-cell'));
    for (let day = 1; day <= days; day += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const cell = this.el('span', 'date-cell');
      const past = iso < this.today();
      if (checkIn && checkOut && iso > checkIn && iso < checkOut) cell.classList.add('in');
      if (iso === checkIn) cell.classList.add('start');
      if (iso === checkOut) cell.classList.add('end');
      const button = this.el('button', iso === this.today() ? 'today' : '', String(day));
      button.type = 'button';
      button.disabled = past;
      if (iso === checkIn || iso === checkOut) button.classList.add('picked');
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        choose(iso);
      });
      cell.append(button);
      grid.append(cell);
    }
    section.append(head, week, grid);
    return section;
  },

  formatDate(iso) {
    const [year, month, day] = iso.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  },

  loader(text) {
    const wrap = this.el('div', 'loader');
    wrap.setAttribute('role', 'status');
    const spin = this.el('span', 'loader-spin');
    spin.setAttribute('aria-hidden', 'true');
    wrap.append(spin);
    if (text) wrap.append(this.el('p', '', text));
    return wrap;
  },

  loading(text, kind, count) {
    const fragment = document.createDocumentFragment();
    fragment.append(this.loader(text));
    const total = count || (kind === 'listing' ? 6 : kind === 'stat' ? 4 : kind === 'room' ? 1 : 2);
    for (let index = 0; index < total; index += 1) fragment.append(this.skeletonCard(kind));
    return fragment;
  },

  skeletonCard(kind) {
    if (kind === 'listing') {
      const card = this.el('article', 'listing skeleton');
      card.setAttribute('aria-hidden', 'true');
      const body = this.el('div', 'listing-body');
      body.append(this.el('span', 'sk sk-line short'), this.el('span', 'sk sk-line'), this.el('span', 'sk sk-line mid'));
      card.append(this.el('div', 'listing-photo sk'), body);
      return card;
    }
    if (kind === 'room') {
      const wrap = this.el('div', 'skeleton');
      wrap.setAttribute('aria-hidden', 'true');
      wrap.append(this.el('span', 'sk sk-line title'));
      const mosaic = this.el('div', 'mosaic');
      for (let index = 0; index < 5; index += 1) mosaic.append(this.el('span', 'sk'));
      wrap.append(mosaic);
      return wrap;
    }
    if (kind === 'stat') {
      const card = this.el('article', 'stat-card skeleton');
      card.setAttribute('aria-hidden', 'true');
      card.append(this.el('span', 'sk sk-line short'), this.el('span', 'sk sk-line mid'));
      return card;
    }
    const card = this.el('article', 'trip-card mb-3 skeleton');
    card.setAttribute('aria-hidden', 'true');
    const row = this.el('div', 'trip');
    const copy = this.el('div', '');
    copy.append(this.el('span', 'sk sk-line short'), this.el('span', 'sk sk-line'), this.el('span', 'sk sk-line mid'));
    row.append(this.el('div', 'trip-photo sk'), copy);
    card.append(row);
    return card;
  },

  loaderRow(columns, text) {
    const row = document.createElement('tr');
    const cell = this.el('td');
    cell.colSpan = columns;
    cell.append(this.loader(text));
    row.append(cell);
    return row;
  },

  showAlert(container, message, kind) {
    container.replaceChildren();
    if (!message) return;
    const alert = this.el('div', `alert alert-${kind || 'danger'}`, message);
    alert.setAttribute('role', 'alert');
    container.append(alert);
  },

  safeNext(value) {
    if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return '/';
    return value;
  },

  toast(message) {
    if (!message) return;
    document.querySelector('.toast-note')?.remove();
    clearTimeout(this.toastTimer);
    const note = this.el('div', 'toast-note');
    note.setAttribute('role', 'status');
    note.append(this.el('span', 'toast-mark', '✓'), this.el('span', '', message));
    const close = this.el('button', 'toast-close', 'Close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => note.remove());
    note.append(close);
    document.body.append(note);
    this.toastTimer = setTimeout(() => note.remove(), 4500);
  },

  saveNotice(message) {
    sessionStorage.setItem('stayease_notice', message);
  },

  showSavedNotice() {
    const message = sessionStorage.getItem('stayease_notice');
    if (!message) return;
    sessionStorage.removeItem('stayease_notice');
    this.toast(message);
  },

  setBusy(button, busy, label) {
    button.disabled = busy;
    if (label) button.textContent = label;
  },

  askCancel(button, onConfirm) {
    const host = button.parentElement;
    if (!host || host.nextElementSibling?.classList.contains('cancel-ask')) return;
    const box = this.el('div', 'cancel-ask');
    box.append(this.el('p', 'mb-2', 'Are you sure you want to cancel this booking?'));
    const row = this.el('div', 'd-flex flex-wrap gap-2');
    const yes = this.el('button', 'btn btn-outline-danger btn-sm', 'Yes');
    const back = this.el('button', 'btn btn-outline-secondary btn-sm', 'Back');
    yes.type = 'button';
    back.type = 'button';
    yes.addEventListener('click', async () => {
      this.setBusy(yes, true, 'Cancelling…');
      back.disabled = true;
      try {
        await onConfirm();
      } catch (err) {
        this.setBusy(yes, false, 'Yes');
        back.disabled = false;
      }
    });
    back.addEventListener('click', () => {
      box.remove();
      button.hidden = false;
    });
    row.append(yes, back);
    box.append(row);
    button.hidden = true;
    host.after(box);
  },

  // A centred card over the page. `content` is a node (or nothing);
  // `buttons` are already-built button elements shown at the bottom.
  dialog(title, content, buttons) {
    const old = document.querySelector('dialog.app-dialog');
    if (old) old.remove();
    const box = this.el('dialog', 'app-dialog');
    const heading = this.el('h2', 'h5 mb-3', title);
    heading.id = 'app-dialog-title';
    box.setAttribute('aria-labelledby', heading.id);
    box.append(heading);
    if (content) box.append(content);
    const foot = this.el('div', 'app-dialog-foot');
    foot.append(...buttons);
    box.append(foot);
    box.addEventListener('close', () => box.remove());
    box.addEventListener('click', (event) => {
      if (event.target === box) box.close();
    });
    document.body.append(box);
    box.showModal();
    return box;
  },

  // Yes / Cancel card. `onConfirm` may throw; the card then stays open.
  confirm(title, message, yesLabel, onConfirm) {
    const yes = this.el('button', 'btn btn-danger', yesLabel);
    const no = this.el('button', 'btn btn-outline-secondary', 'Cancel');
    yes.type = 'button';
    no.type = 'button';
    const error = this.el('div', '');
    const body = this.el('div', '');
    body.append(this.el('p', 'mb-2', message), error);
    const box = this.dialog(title, body, [no, yes]);
    no.addEventListener('click', () => box.close());
    yes.addEventListener('click', async () => {
      this.setBusy(yes, true, 'Working…');
      no.disabled = true;
      try {
        await onConfirm();
        box.close();
      } catch (err) {
        this.showAlert(error, err.message);
        this.setBusy(yes, false, yesLabel);
        no.disabled = false;
      }
    });
    no.focus();
    return box;
  },

  status(value) {
    const node = this.el('span', `status status-${value}`, value);
    return node;
  },

  photos(typeName) {
    const library = {
      Standard: [
        'https://images.unsplash.com/photo-1611892440504-42a792e24d32?auto=format&fit=crop&w=1400&q=80',
        'https://images.unsplash.com/photo-1631049307264-da0ec9d70304?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1590490360182-c33d57733427?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1560185007-cde436f6a4d0?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?auto=format&fit=crop&w=900&q=80',
      ],
      Deluxe: [
        'https://images.unsplash.com/photo-1591088398332-8a7791972843?auto=format&fit=crop&w=1400&q=80',
        'https://images.unsplash.com/photo-1582719478250-c89cae4dc85b?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1578683010236-d716f9a3f461?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1618773928121-c32242e63f39?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=900&q=80',
      ],
      Suite: [
        'https://images.unsplash.com/photo-1595576508898-0ad5c879a061?auto=format&fit=crop&w=1400&q=80',
        'https://images.unsplash.com/photo-1616594039964-ae9021a400a0?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1631049552057-403cdb8f0658?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1505693416388-ac5ce068fe85?auto=format&fit=crop&w=900&q=80',
        'https://images.unsplash.com/photo-1566665797739-1674de7a421a?auto=format&fit=crop&w=900&q=80',
      ],
    };
    return library[typeName] || library.Standard;
  },

  photo(typeName, imageUrl, roomNumber) {
    if (imageUrl && (/^https?:\/\//i.test(imageUrl) || /^\/api\/rooms\/\d+\/image\?v=\d+$/.test(imageUrl))) return imageUrl;
    const list = this.photos(typeName);
    const number = Number(String(roomNumber || '').replace(/\D/g, '')) || 0;
    return list[number % list.length];
  },

  listingCard(room, href) {
    const card = this.el('article', 'listing');
    const photo = this.el('div', 'listing-photo');
    const img = this.el('img');
    img.alt = '';
    img.src = this.photo(room.typeName, room.imageUrl, room.roomNumber);
    photo.append(img);
    const link = this.el('a', 'listing-body');
    link.href = href;
    link.append(this.el('p', 'listing-kicker', 'StayEase'));
    const title = this.el('div', 'listing-title-row');
    title.append(this.el('h3', '', `Room ${room.roomNumber}`));
    if (Number(room.reviewCount) > 0) {
      title.append(this.el('span', '', `★ ${this.ratingLabel(room.averageRating)}`));
    }
    link.append(title);
    link.append(this.el('p', 'listing-meta', `${room.typeName} · up to ${room.capacity} guests · floor ${room.floor}`));
    const price = this.el('p', 'night-price');
    price.append(this.el('strong', '', this.money(room.basePrice)), document.createTextNode(' night'));
    link.append(price);
    card.append(photo, link);
    return card;
  },

  amenityIcon(name) {
    const marks = {
      'Wi-Fi': 'M5 9.5c3.9-3.6 10.1-3.6 14 0M8 13c2.2-2 5.8-2 8 0M12 17.2h.01',
      'Air conditioning': 'M12 3v18M4.6 7.6l14.8 8.8M4.6 16.4l14.8-8.8',
      TV: 'M4 7h16v10H4zM8 20h8',
      'Work desk': 'M4 9h16M7 9v9M17 9v9M4 14h16',
      'Mini bar': 'M9 3h6v5H9zM8 8h8v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V8z',
      'Coffee maker': 'M6 9h10v5a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4V9zM16 11h2.2a2.2 2.2 0 0 1 0 4.4H16M8 4c.4 1.2 1.4 1.2 1.4 2.6M12 4c.4 1.2 1.4 1.2 1.4 2.6',
      Balcony: 'M4 11h16M6 11v8M18 11v8M4 19h16M9 11V7h6v4',
      Bathtub: 'M5 12h14v3a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4v-3zM7 12V8a2 2 0 0 1 2-2h1',
    };
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', marks[name] || 'M12 6v12M6 12h12');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '1.8');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    svg.append(path);
    return svg;
  },

  logoMark() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 32 32');
    svg.setAttribute('width', '28');
    svg.setAttribute('height', '28');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill', '#ff385c');
    path.setAttribute('d', 'M16 3l11 10h-3v12h-6v-7h-4v7H8V13H5L16 3z');
    svg.append(path);
    return svg;
  },

  async mountHeader(active) {
    const header = document.querySelector('#app-header');
    let user = null;
    if (API.token()) {
      try {
        user = await API.request('/api/users/me');
      } catch (err) {
        if (err.status === 401) API.clearSession();
      }
    }

    const bar = this.el('header', 'site-header');
    const inner = this.el('div', 'header-inner');
    const brand = this.el('a', 'logo');
    brand.href = '/';
    brand.append(this.logoMark(), this.el('span', '', 'stayease'));
    const links = this.el('nav', 'header-links');
    const pages = [
      ['/', 'Explore'],
      ['/bookings.html', 'Trips'],
    ];
    if (user) {
      pages.push(['/history.html', 'History'], ['/profile.html', 'Profile']);
    }
    pages.forEach(([href, label]) => {
      const link = this.el('a', active === href ? 'active' : '', label);
      link.href = href;
      links.append(link);
    });
    if (user && user.role === 'admin') {
      const admin = this.el('a', active === '/admin.html' ? 'active' : '', 'Admin');
      admin.href = '/admin.html';
      links.append(admin);
    }
    const menu = this.el('div', 'user-menu');
    if (user) {
      const chip = this.el('button', 'menu-chip');
      chip.type = 'button';
      chip.append(this.el('span', 'avatar', user.name.slice(0, 1).toUpperCase()), this.el('span', '', 'Log out'));
      chip.addEventListener('click', () => {
        API.clearSession();
        window.location.href = '/';
      });
      menu.append(chip);
    } else {
      const login = this.el('a', 'menu-chip', 'Log in');
      login.href = '/login.html';
      menu.append(login);
    }
    inner.append(brand, links, menu);
    bar.append(inner);

    const tabs = [
      ['/', 'Explore'],
      ['/bookings.html', 'Trips'],
      ['/history.html', 'History'],
      ['/profile.html', 'Profile'],
    ];
    if (user && user.role === 'admin') tabs.push(['/admin.html', 'Admin']);
    const tabbar = this.el('nav', 'tabbar');
    tabs.forEach(([href, label]) => {
      const link = this.el('a', active === href ? 'active' : '', label);
      link.href = href;
      tabbar.append(link);
    });
    const oldBar = document.querySelector('.tabbar');
    if (oldBar) oldBar.remove();
    document.body.append(tabbar);
    header.replaceChildren(bar);
    this.placeBackLink();
    this.mountFooter();
    this.showSavedNotice();
    return user;
  },

  placeBackLink() {
    const path = window.location.pathname;
    if (['/', '/index.html', '/login.html', '/register.html', '/forgot.html', '/reset.html'].includes(path)) return;
    const main = document.querySelector('main');
    if (!main || main.querySelector('.back-link')) return;
    const link = this.backLink(path === '/book.html' ? this.roomBackHref() : '');
    const heading = main.querySelector('h1');
    if (heading) heading.before(link);
    else main.prepend(link);
  },

  roomBackHref() {
    const params = new URLSearchParams(window.location.search);
    const roomId = params.get('roomId') || '';
    if (!/^\d+$/.test(roomId)) return '';
    const back = new URLSearchParams({ id: roomId });
    ['checkIn', 'checkOut', 'guests'].forEach((key) => {
      const value = params.get(key);
      if (value) back.set(key, value);
    });
    return `/room.html?${back.toString()}`;
  },

  backLink(href) {
    const link = this.el('a', 'back-link');
    link.href = href || '/';
    link.setAttribute('aria-label', 'Go back');
    const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    arrow.setAttribute('viewBox', '0 0 24 24');
    arrow.setAttribute('width', '22');
    arrow.setAttribute('height', '22');
    arrow.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M15 5l-7 7 7 7');
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', 'currentColor');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    arrow.append(path);
    link.append(arrow);
    link.addEventListener('click', (event) => {
      if (href) return;
      let sameSite = false;
      try {
        sameSite = Boolean(document.referrer) && new URL(document.referrer).origin === window.location.origin;
      } catch (err) {
        sameSite = false;
      }
      if (sameSite) {
        event.preventDefault();
        window.history.back();
      }
    });
    return link;
  },

  mountFooter() {
    let footer = document.querySelector('.site-footer');
    if (!footer) {
      footer = this.el('footer', 'container site-footer');
      document.body.append(footer);
    }
    const terms = this.el('a', '', 'Terms');
    terms.href = '/terms.html';
    const privacy = this.el('a', '', 'Privacy');
    privacy.href = '/privacy.html';
    footer.replaceChildren(
      document.createTextNode('StayEase · one hotel, booked directly. '),
      terms,
      document.createTextNode(' · '),
      privacy,
    );
  },

  async requireUser(active, role) {
    const user = await this.mountHeader(active);
    if (!user) {
      const next = `${window.location.pathname}${window.location.search}`;
      window.location.href = `/login.html?next=${encodeURIComponent(next)}`;
      return null;
    }
    if (role && user.role !== role) {
      window.location.href = '/';
      return null;
    }
    return user;
  },
};
