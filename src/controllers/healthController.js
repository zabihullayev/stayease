const { ping } = require('../db/health');

async function getHealth(req, res, next) {
  try {
    await ping();
    res.status(200).json({ status: 'ok' });
  } catch (err) {
    const wrapped = new Error('Database health check failed');
    wrapped.status = 503;
    wrapped.publicMessage = 'Service unavailable';
    wrapped.cause = err;
    next(wrapped);
  }
}

module.exports = { getHealth };
