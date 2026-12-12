const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const pool = require('../src/db/pool');

const base = process.env.TEST_BASE || 'http://localhost:8080';

function iso(offset) {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

async function api(path, options = {}) {
  const headers = {};
  if (options.body) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  const response = await fetch(`${base}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (err) {
      data = { error: text };
    }
  }
  return { status: response.status, data };
}

let tokens;

after(() => pool.end());

before(async () => {
  const health = await api('/health');
  assert.equal(health.status, 200, 'Start the server before running tests.');
  const logins = await Promise.all([
    ['guest1', 'guest1@stayease.test', 'Guest123!'],
    ['guest2', 'guest2@stayease.test', 'Guest123!'],
    ['admin', 'admin@stayease.test', 'Admin123!'],
  ].map(([, email, password]) => api('/api/auth/login', {
    method: 'POST',
    body: { email, password },
  })));
  logins.forEach((login) => assert.equal(login.status, 200, JSON.stringify(login.data)));
  tokens = {
    guest1: logins[0].data.token,
    guest2: logins[1].data.token,
    admin: logins[2].data.token,
  };
});

test('two guests booking the same room at once get one stay and one conflict', async () => {
  const checkIn = iso(450);
  const checkOut = iso(452);
  const rooms = await api(`/api/rooms?checkIn=${checkIn}&checkOut=${checkOut}&guests=1`);
  assert.equal(rooms.status, 200);
  assert.ok(rooms.data.length > 0);
  const room = rooms.data[0];
  const body = { roomId: room.id, checkIn, checkOut, guests: 1, totalPrice: 1 };
  const [first, second] = await Promise.all([
    api('/api/bookings', { method: 'POST', token: tokens.guest1, body }),
    api('/api/bookings', { method: 'POST', token: tokens.guest2, body }),
  ]);
  const statuses = [first.status, second.status].sort((left, right) => left - right);
  assert.deepEqual(statuses, [201, 409]);
  const winner = first.status === 201 ? first : second;
  const winnerToken = first.status === 201 ? tokens.guest1 : tokens.guest2;
  const loserToken = first.status === 201 ? tokens.guest2 : tokens.guest1;
  assert.equal(Number(winner.data.totalPrice), 2 * Number(room.basePrice));
  const hidden = await api(`/api/bookings/${winner.data.id}`, { method: 'DELETE', token: loserToken });
  assert.equal(hidden.status, 404);
  const cancelled = await api(`/api/bookings/${winner.data.id}`, { method: 'DELETE', token: winnerToken });
  assert.equal(cancelled.status, 200);
});

test('a guest can review only their own completed stay, and only once', async () => {
  const checkIn = iso(520);
  const checkOut = iso(522);
  const rooms = await api(`/api/rooms?checkIn=${checkIn}&checkOut=${checkOut}&guests=1`);
  assert.equal(rooms.status, 200);
  const room = rooms.data[0];
  const booked = await api('/api/bookings', {
    method: 'POST',
    token: tokens.guest1,
    body: { roomId: room.id, checkIn, checkOut, guests: 1 },
  });
  assert.equal(booked.status, 201, JSON.stringify(booked.data));
  const id = booked.data.id;
  const tooSoon = await api(`/api/bookings/${id}/review`, {
    method: 'POST',
    token: tokens.guest1,
    body: { rating: 5, comment: 'Too early' },
  });
  assert.equal(tooSoon.status, 400);
  // An unpaid stay that has not started cannot be marked completed, even by an admin.
  const shortcut = await api(`/api/bookings/${id}`, {
    method: 'PUT',
    token: tokens.admin,
    body: { status: 'completed' },
  });
  assert.equal(shortcut.status, 400);
  // A finished stay needs a payment and time to pass, so the test sets it up in the database.
  await pool.query(`UPDATE bookings SET status = 'completed' WHERE id = $1`, [id]);
  const stranger = await api(`/api/bookings/${id}/review`, {
    method: 'POST',
    token: tokens.guest2,
    body: { rating: 1, comment: 'Not my stay' },
  });
  assert.equal(stranger.status, 404);
  const saved = await api(`/api/bookings/${id}/review`, {
    method: 'POST',
    token: tokens.guest1,
    body: { rating: 4, comment: 'Comfortable and quiet.' },
  });
  assert.equal(saved.status, 201);
  const again = await api(`/api/bookings/${id}/review`, {
    method: 'POST',
    token: tokens.guest1,
    body: { rating: 3, comment: 'Second try' },
  });
  assert.equal(again.status, 409);
  const listed = await api(`/api/rooms/${room.id}/reviews`);
  assert.equal(listed.status, 200);
  assert.ok(listed.data.some((review) => review.comment === 'Comfortable and quiet.'));
});

test('amenity search returns only rooms that offer it', async () => {
  const balcony = await api('/api/rooms?amenity=Balcony');
  assert.equal(balcony.status, 200);
  assert.ok(balcony.data.length > 0);
  assert.ok(balcony.data.every((room) => room.amenities.includes('Balcony')));
  const wifi = await api('/api/rooms?amenity=' + encodeURIComponent('Wi-Fi'));
  assert.equal(wifi.status, 200);
  const both = await api('/api/rooms?amenity=Balcony&amenity=' + encodeURIComponent('Wi-Fi'));
  assert.equal(both.status, 200);
  assert.ok(both.data.length > 0);
  assert.ok(both.data.length <= balcony.data.length);
  assert.ok(both.data.every((room) => room.amenities.includes('Balcony') && room.amenities.includes('Wi-Fi')));
});

test('the audit log is admin only and hides password hashes', async () => {
  const denied = await api('/api/audit-log', { token: tokens.guest1 });
  assert.equal(denied.status, 403);
  const allowed = await api('/api/audit-log', { token: tokens.admin });
  assert.equal(allowed.status, 200);
  assert.ok(Array.isArray(allowed.data));
  const auditText = JSON.stringify(allowed.data);
  assert.equal(auditText.includes('password_hash'), false);
  assert.equal(auditText.includes('$2a$'), false);
  assert.equal(auditText.includes('$2b$'), false);
});

test('an admin cannot cancel a paid reservation but can cancel an unpaid one', async () => {
  const checkIn = iso(560);
  const checkOut = iso(562);
  const rooms = await api(`/api/rooms?checkIn=${checkIn}&checkOut=${checkOut}&guests=1`);
  assert.equal(rooms.status, 200);
  const book = (room) => api('/api/bookings', {
    method: 'POST',
    token: tokens.guest2,
    body: { roomId: room.id, checkIn, checkOut, guests: 1 },
  });
  const [paid, unpaid] = await Promise.all([book(rooms.data[0]), book(rooms.data[1])]);
  assert.equal(paid.status, 201, JSON.stringify(paid.data));
  assert.equal(unpaid.status, 201, JSON.stringify(unpaid.data));
  // Paying through Stripe needs a browser, so the test records the payment directly.
  await pool.query(
    `INSERT INTO payments (booking_id, amount, method, status, paid_at, stripe_payment_intent)
     VALUES ($1, $2, 'card', 'paid', NOW(), $3)`,
    [paid.data.id, paid.data.totalPrice, `pi_test_${paid.data.id}`]
  );
  await pool.query(`UPDATE bookings SET status = 'confirmed' WHERE id = $1`, [paid.data.id]);
  try {
    const removed = await api(`/api/bookings/${paid.data.id}`, { method: 'DELETE', token: tokens.admin });
    assert.equal(removed.status, 400);
    const changed = await api(`/api/bookings/${paid.data.id}`, {
      method: 'PUT',
      token: tokens.admin,
      body: { status: 'cancelled' },
    });
    assert.equal(changed.status, 400);
    const still = await pool.query('SELECT status FROM bookings WHERE id = $1', [paid.data.id]);
    assert.equal(still.rows[0].status, 'confirmed');

    const cancelled = await api(`/api/bookings/${unpaid.data.id}`, { method: 'DELETE', token: tokens.admin });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.data.status, 'cancelled');
  } finally {
    await pool.query('DELETE FROM payments WHERE booking_id = $1', [paid.data.id]);
    await pool.query(`UPDATE bookings SET status = 'cancelled' WHERE id = $1`, [paid.data.id]);
  }
});

test('only an admin can upload a room picture, and only real image files are accepted', async () => {
  const rooms = await api('/api/rooms');
  const room = rooms.data[0];
  // Smallest valid PNG: a 1x1 transparent pixel.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  const upload = (token, body, type) => fetch(`${base}/api/rooms/${room.id}/image`, {
    method: 'PUT',
    headers: { 'Content-Type': type, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body,
  });
  try {
    assert.equal((await upload(null, png, 'image/png')).status, 401);
    assert.equal((await upload(tokens.guest1, png, 'image/png')).status, 403);
    // A text file sent with an image content type is rejected by its first bytes.
    assert.equal((await upload(tokens.admin, Buffer.from('<script>alert(1)</script>'), 'image/jpeg')).status, 415);
    assert.equal((await upload(tokens.admin, Buffer.alloc(2 * 1024 * 1024 + 1, 0xff), 'image/jpeg')).status, 413);

    const saved = await upload(tokens.admin, png, 'image/png');
    assert.equal(saved.status, 200);
    const updated = await saved.json();
    assert.equal(updated.hasUpload, true);
    assert.match(updated.imageUrl, new RegExp(`^/api/rooms/${room.id}/image\\?v=\\d+$`));

    const image = await fetch(`${base}${updated.imageUrl}`);
    assert.equal(image.status, 200);
    assert.equal(image.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), png);
  } finally {
    const removed = await api(`/api/rooms/${room.id}/image`, { method: 'DELETE', token: tokens.admin });
    assert.equal(removed.status, 200);
    assert.equal(removed.data.hasUpload, false);
  }
  assert.equal((await fetch(`${base}/api/rooms/${room.id}/image`)).status, 404);
});
