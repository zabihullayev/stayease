const rateLimit = require('express-rate-limit');

function limited(max, options = {}) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    ...options,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res) {
      res.status(429).json({ error: 'Too many requests. Try again later.' });
    },
  });
}

module.exports = {
  apiLimiter: limited(300),
  // Only failed sign-ins count, so normal use and repeated test runs are not locked out.
  loginLimiter: limited(5, { skipSuccessfulRequests: true }),
  registerLimiter: limited(10),
  forgotLimiter: limited(5),
};
