const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const { loginLimiter, registerLimiter } = require('../middleware/rateLimits');
const { registerSchema, loginSchema } = require('../validators/auth');
const auth = require('../controllers/authController');

const router = express.Router();

router.post('/register', registerLimiter, validate(registerSchema), asyncHandler(auth.register));
router.post('/login', loginLimiter, validate(loginSchema), asyncHandler(auth.login));

module.exports = router;
