const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const { loginLimiter, registerLimiter, forgotLimiter } = require('../middleware/rateLimits');
const { registerSchema, loginSchema, forgotSchema, resetSchema } = require('../validators/auth');
const auth = require('../controllers/authController');

const router = express.Router();

router.post('/register', registerLimiter, validate(registerSchema), asyncHandler(auth.register));
router.post('/login', loginLimiter, validate(loginSchema), asyncHandler(auth.login));
router.post('/forgot', forgotLimiter, validate(forgotSchema), asyncHandler(auth.forgot));
router.post('/reset', forgotLimiter, validate(resetSchema), asyncHandler(auth.resetPassword));

module.exports = router;
