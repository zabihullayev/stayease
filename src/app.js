const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const healthRoutes = require('./routes/health');
const authRoutes = require('./routes/auth');
const roomRoutes = require('./routes/rooms');
const bookingRoutes = require('./routes/bookings');
const userRoutes = require('./routes/users');
const auditRoutes = require('./routes/audit');
const errorHandler = require('./middleware/errorHandler');
const { apiLimiter } = require('./middleware/rateLimits');
const live = require('./live');
const stripeCheckout = require('./payments/stripeCheckout');

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is not set');
}

// Builds the Express app without starting a server. src/server.js listens on
// a port for local and long-running hosts. On Vercel this file is the entry
// point: the exported app runs as a serverless function and public/ is served
// by Vercel's CDN. Socket.IO and the one-minute housekeeping timer need a
// long-running process, so they only run through src/server.js; housekeeping
// still runs on each booking request.
const app = express();
const publicDir = path.join(__dirname, '../public');
const allowedOrigin = process.env.CORS_ORIGIN || 'http://localhost:8080';
app.locals.allowedOrigin = allowedOrigin;

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  crossOriginEmbedderPolicy: false,
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", 'https://cdn.jsdelivr.net', 'https://fonts.googleapis.com'],
      scriptSrc: ["'self'", 'https://cdn.jsdelivr.net'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'", 'https://checkout.stripe.com'],
    },
  },
}));
app.use(cors({
  origin: allowedOrigin,
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
}));
app.use(express.json({ limit: '10kb' }));

app.use(healthRoutes);
app.use('/api', apiLimiter);
app.get('/api/config', (req, res) => {
  res.status(200).json({ live: live.enabled(), payments: stripeCheckout.configured() });
});
app.use('/api/auth', authRoutes);
app.use('/api', roomRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/users', userRoutes);
app.use('/api/audit-log', auditRoutes);
app.use(express.static(publicDir));

app.use((req, res) => {
  if (req.path.startsWith('/api') || req.path === '/health') {
    res.status(404).json({ error: 'Not found' });
    return;
  }
  res.status(404).sendFile(path.join(publicDir, '404.html'), (err) => {
    if (err && !res.headersSent) {
      res.status(404).json({ error: 'Not found' });
    }
  });
});

app.use(errorHandler);

module.exports = app;
