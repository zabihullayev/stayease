const Stripe = require('stripe');
const { httpError } = require('../middleware/httpError');

function secretKey() {
  return process.env.STRIPE_SECRET_KEY || '';
}

// True when a Stripe test key is set. Only this yes/no is ever exposed.
function configured() {
  return secretKey().startsWith('sk_test_');
}

function client() {
  const key = secretKey();
  if (!key.startsWith('sk_test_')) {
    throw httpError(503, 'Stripe test mode is not configured.');
  }
  return new Stripe(key, { timeout: 15000, maxNetworkRetries: 1 });
}

function toCents(amount) {
  const [whole, fraction = ''] = String(amount).split('.');
  const cents = `${fraction}00`.slice(0, 2);
  return (Number(whole) * 100) + Number(cents);
}

function stripeError(err, message) {
  const wrapped = httpError(502, message);
  wrapped.cause = err;
  return wrapped;
}

function origin() {
  return (process.env.CORS_ORIGIN || 'http://localhost:8080').replace(/\/$/, '');
}

async function createCheckout(booking, user) {
  const stripe = client();
  const query = new URLSearchParams({
    bookingId: String(booking.id),
    roomId: String(booking.roomId),
    checkIn: booking.checkIn,
    checkOut: booking.checkOut,
    guests: String(booking.guests),
  });
  const base = `${origin()}/book.html?${query.toString()}`;
  try {
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      allowed_payment_method_types: ['card'],
      customer_email: user.email,
      client_reference_id: String(booking.id),
      success_url: `${base}&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}&payment=cancelled`,
      metadata: {
        bookingId: String(booking.id),
        userId: String(user.id),
      },
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: toCents(booking.totalPrice),
          product_data: {
            name: `Room ${booking.roomNumber}`,
            description: `${booking.checkIn} to ${booking.checkOut}`,
          },
        },
      }],
    });
    if (!session.url || !session.url.startsWith('https://checkout.stripe.com/')) {
      throw httpError(502, 'Payment could not be started. Try again.');
    }
    return session.url;
  } catch (err) {
    if (err.status) throw err;
    throw stripeError(err, 'Payment could not be started. Try again.');
  }
}

async function retrieve(sessionId) {
  const stripe = client();
  try {
    return await stripe.checkout.sessions.retrieve(sessionId);
  } catch (err) {
    throw stripeError(err, 'This payment could not be confirmed.');
  }
}

function matches(session, booking, user) {
  const intentId = typeof session.payment_intent === 'string' ? session.payment_intent : '';
  return Boolean(
    session
    && session.livemode === false
    && session.mode === 'payment'
    && session.status === 'complete'
    && session.payment_status === 'paid'
    && session.currency === 'usd'
    && session.amount_total === toCents(booking.totalPrice)
    && session.metadata
    && session.metadata.bookingId === String(booking.id)
    && session.metadata.userId === String(user.id)
    && intentId.startsWith('pi_')
  );
}

async function refund(paymentIntentId) {
  const stripe = client();
  try {
    await stripe.refunds.create({ payment_intent: paymentIntentId });
  } catch (err) {
    if (err.code === 'charge_already_refunded') return;
    throw stripeError(err, 'The payment could not be refunded.');
  }
}

module.exports = { configured, createCheckout, retrieve, matches, refund };
