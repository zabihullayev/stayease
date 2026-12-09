const path = require('path');
const http = require('http');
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
const housekeeping = require('./housekeeping');

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET is not set');
}

const app = express();
const publicDir = path.join(__dirname, '../public');
const allowedOrigin = process.env.CORS_ORIGIN || 'http://localhost:8080';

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
      imgSrc: ["'self'", 'data:', 'https:'],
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

const port = Number(process.env.PORT) || 8080;
const server = http.createServer(app);
live.attach(server, allowedOrigin);

server.listen(port, () => {
  console.log(`StayEase listening on port ${port}`);
  housekeeping.start();
});
