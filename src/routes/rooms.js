const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, optionalAuth, requireRole } = require('../middleware/requireAuth');
const schemas = require('../validators/resources');
const rooms = require('../controllers/roomsController');

const router = express.Router();

router.get('/room-types', asyncHandler(rooms.listTypes));
router.post('/room-types', requireAuth, requireRole('admin'), validate(schemas.createRoomTypeSchema), asyncHandler(rooms.createType));
router.put('/room-types/:id', requireAuth, requireRole('admin'), validate(schemas.updateRoomTypeSchema), asyncHandler(rooms.updateType));
router.delete('/room-types/:id', requireAuth, requireRole('admin'), validate(schemas.roomIdSchema), asyncHandler(rooms.removeType));

router.get('/rooms', optionalAuth, validate(schemas.searchRoomsSchema), asyncHandler(rooms.listRooms));
router.get('/rooms/:id/reviews', validate(schemas.roomIdSchema), asyncHandler(rooms.listReviews));
router.get('/rooms/:id', validate(schemas.roomIdSchema), asyncHandler(rooms.getRoom));
router.post('/rooms', requireAuth, requireRole('admin'), validate(schemas.createRoomSchema), asyncHandler(rooms.createRoom));
router.put('/rooms/:id', requireAuth, requireRole('admin'), validate(schemas.updateRoomSchema), asyncHandler(rooms.updateRoom));
router.delete('/rooms/:id', requireAuth, requireRole('admin'), validate(schemas.roomIdSchema), asyncHandler(rooms.removeRoom));

module.exports = router;
