# StayEase

Single-hotel reservation website. Open http://localhost:8080 after the server starts.

Live: https://stayease-one-lovat.vercel.app

## Prerequisites

- Node.js 20 or newer
- PostgreSQL running locally and reachable with `DATABASE_URL`

`psql` is not required. `npm run db:init` uses the `pg` driver.

Optional local database:

```bash
docker start stayease-pg 2>/dev/null || docker run --name stayease-pg -e POSTGRES_PASSWORD=postgres -p 5432:5432 -d postgres:16
```

## Setup

```bash
cp .env.example .env
npm install
npm run db:init
npm start
```

`npm run db:init` creates the `stayease` database if it does not exist, then drops and recreates every application table and loads seed data. Stop the server before running it again. It refuses to run when `NODE_ENV=production` unless `ALLOW_DB_RESET=true`.

To update a database that already has data, run `npm run db:migrate` instead. It applies the files in `db/migrations` and never drops anything. To run it against the Vercel database, use `ENV_FILE=.env.local npm run db:migrate`.

## Environment variables

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port. Defaults to 8080. |
| `NODE_ENV` | `production` turns on verified SSL for the database connection. Only `development` shows password reset links on the page; any other value, or none, hides them. Set `production` on the host. |
| `DATABASE_URL` | Postgres connection string. The path must be the application database name, for example `stayease`. |
| `JWT_SECRET` | Secret used to sign login tokens. |
| `CORS_ORIGIN` | Browser origin allowed to call the API. Locally this is `http://localhost:8080`. |
| `DATABASE_CA` | Production only. The database provider's CA certificate (PEM) if Node does not already trust it. |
| `DATABASE_SSL_VERIFY` | Production only. Defaults to `true`. Set `false` only if the provider gives no CA certificate. |
| `ALLOW_DB_RESET` | Set to `true` to allow `npm run db:init` when `NODE_ENV=production`. |
| `STRIPE_SECRET_KEY` | Stripe test secret. It must start with `sk_test_`. Live keys are rejected. Leave it empty until you add your own test key. |

## Health check

```bash
curl http://localhost:8080/health
```

`200` and `{ "status": "ok" }` means the app can reach Postgres. If the database is down, the response is `503` and `{ "error": "Service unavailable" }`.

## Test accounts

Passwords are stored as bcrypt hashes. These plaintext values are for local testing only.

| Role | Email | Password |
| --- | --- | --- |
| Admin | admin@stayease.test | Admin123! |
| Guest | guest1@stayease.test | Guest123! |
| Guest | guest2@stayease.test | Guest123! |
| Guest | guest3@stayease.test | Guest123! |

## Tests

Start the server, then run:

```bash
npm test
```

The suite logs in as the seed accounts and checks the live API. It also connects to the database with `DATABASE_URL` to mark one stay completed, because a finished stay needs a payment and time to pass. One test sends two booking requests for the same room and dates at the same time. One response is `201` and the other is `409`. The saved total is nights times the room price, even if the client sends a different total. The losing guest gets `404` when they try to cancel the winner's stay.

## API

| Method | Path | Who |
| --- | --- | --- |
| GET | `/health` | anyone |
| GET | `/api/config` | anyone. `live`: Socket.IO updates are running. `payments`: a Stripe test key is set (the key itself is never sent) |
| POST | `/api/auth/register` | anyone, always creates a guest |
| POST | `/api/auth/login` | anyone |
| POST | `/api/auth/forgot` | anyone. With `NODE_ENV=development` it returns a one-time reset link, because this copy does not send email. |
| POST | `/api/auth/reset` | anyone with a valid reset token |
| GET | `/api/room-types` | anyone |
| POST, PUT, DELETE | `/api/room-types` and `/api/room-types/:id` | admin |
| GET | `/api/rooms?checkIn&checkOut&guests&type&amenity` | anyone |
| GET | `/api/rooms/:id` and `/api/rooms/:id/reviews` | anyone |
| POST, PUT, DELETE | `/api/rooms` and `/api/rooms/:id` | admin |
| GET | `/api/rooms/:id/image` (the uploaded picture) | anyone |
| PUT, DELETE | `/api/rooms/:id/image` (raw JPEG, PNG or WebP body, 2 MB max) | admin |
| POST | `/api/bookings` | guest or admin, price computed on the server |
| GET | `/api/bookings/my` | the signed-in guest |
| GET | `/api/bookings` | admin |
| PUT | `/api/bookings/:id` | owner for dates, admin for status |
| DELETE | `/api/bookings/:id` | owner or admin; another guest gets 404 |
| POST | `/api/bookings/:id/payment` | owner. Returns a Stripe test checkout URL. The card is entered on Stripe, not stored here. |
| POST | `/api/bookings/:id/payment/confirm` | owner, body `{ "sessionId": "cs_test_..." }`. Marks the stay paid after Stripe confirms it. |
| POST | `/api/bookings/:id/review` | owner, only after the stay is completed |
| GET, PUT | `/api/users/me` | signed-in user. Changing the email needs `currentPassword`. |
| PUT | `/api/users/me/password` | signed-in user. Returns a new token; tokens issued before the change stop working. |
| DELETE | `/api/users/me` | guest, after the password is confirmed and upcoming stays are cancelled |
| GET | `/api/users` | admin |
| GET | `/api/audit-log` | admin |

Guests can change the dates of an unpaid stay until 48 hours before check-in, and can cancel that unpaid stay at any time before it is paid or the 30-minute hold ends. A paid stay can be cancelled until 48 hours before check-in, and its dates cannot be changed. Inside those 48 hours the server rejects a guest cancellation of a paid stay. Cancelling a paid stay refunds the Stripe test payment. Reviews are one per completed booking. Rooms with no reviews do not show a rating.

## Security notes

- Sign-in allows 5 failed attempts per 15 minutes per IP. Successful sign-ins do not count. Registration allows 10 attempts per 15 minutes.
- Each login token carries a fingerprint of the password hash, so changing or resetting a password signs out every other device.
- An admin can move a booking only from pending to cancelled, or from confirmed to cancelled or completed (completed only after check-in). Cancelled and completed bookings are final.
- Room pictures are checked by their first bytes (JPEG, PNG or WebP only), limited to 2 MB, and stored in Postgres because Vercel does not keep uploaded files. The browser shrinks photos before upload.
- Staff cannot cancel a reservation the guest has paid for (400). Only the guest can cancel a paid stay, and the refund goes through Stripe.
- Cancelling a paid stay refunds Stripe inside the same database transaction. If the refund fails, the cancellation is rolled back.

## Deployment (Vercel)

- `src/app.js` builds the Express app and is the Vercel entry point (`vercel.json` → `services`). Vercel serves `public/` from its CDN and runs the app as a serverless function.
- `vercel.json` adds the same security headers to the static pages that helmet adds to API responses.
- The database is Neon Postgres from the Vercel Marketplace. It sets `DATABASE_URL`, and the connection verifies Neon's TLS certificate.
- Project environment variables: `DATABASE_URL` (from Neon), `JWT_SECRET` (random), `CORS_ORIGIN` (the production URL) and `STRIPE_SECRET_KEY` (`sk_test_` only). Vercel sets `NODE_ENV=production`.
- Load the schema once from a local machine, using the database URL from `vercel env pull`:
  `DATABASE_URL="<neon url>" NODE_ENV=production ALLOW_DB_RESET=true npm run db:init`. Then change the seeded admin password, because the one above is public.
- Not available on Vercel: Socket.IO live updates and the one-minute housekeeping timer, because both need a long-running process. Pages ask `/api/config` and skip live updates. Expired holds and finished stays are still settled on each booking request. Rate-limit counters are kept per function instance.
- `npm start` (`src/server.js`) still runs everything, including live updates, on a normal server. `render.yaml` describes that setup on Render.
