const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/requireAuth');
const { updateProfileSchema, changePasswordSchema, deleteAccountSchema } = require('../validators/users');
const users = require('../controllers/usersController');

const router = express.Router();

router.get('/me', requireAuth, asyncHandler(users.me));
router.get('/me/history', requireAuth, asyncHandler(users.history));
router.put('/me', requireAuth, validate(updateProfileSchema), asyncHandler(users.updateMe));
router.put('/me/password', requireAuth, validate(changePasswordSchema), asyncHandler(users.changePassword));
router.delete('/me', requireAuth, validate(deleteAccountSchema), asyncHandler(users.removeMe));
router.get('/', requireAuth, requireRole('admin'), asyncHandler(users.list));

module.exports = router;
