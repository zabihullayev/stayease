const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/requireAuth');
const schemas = require('../validators/resources');
const audit = require('../controllers/auditController');

const router = express.Router();

router.get('/', requireAuth, requireRole('admin'), validate(schemas.auditListSchema), asyncHandler(audit.list));

module.exports = router;
