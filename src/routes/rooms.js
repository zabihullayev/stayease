const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, optionalAuth, requireRole } = require('../middleware/requireAuth');
const schemas = require('../validators/resources');
const rooms = require('../controllers/roomsController');
const { httpError } = require('../middleware/httpError');

const router = express.Router();

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const rawImage = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_IMAGE_BYTES });
function readImage(req, res, next) {
  rawImage(req, res, (err) => {
    if (err && err.type === 'entity.too.large') {
      return next(httpError(413, 'The picture must be 2 MB or smaller.'));
    }
    return next(err);
  });
}

router.get('/room-types', asyncHandler(rooms.listTypes));
router.post('/room-types', requireAuth, requireRole('admin'), validate(schemas.createRoomTypeSchema), asyncHandler(rooms.createType));
router.put('/room-types/:id', requireAuth, requireRole('admin'), validate(schemas.updateRoomTypeSchema), asyncHandler(rooms.updateType));
router.delete('/room-types/:id', requireAuth, requireRole('admin'), validate(schemas.roomIdSchema), asyncHandler(rooms.removeType));

router.get('/rooms', optionalAuth, validate(schemas.searchRoomsSchema), asyncHandler(rooms.listRooms));
router.get('/rooms/:id/reviews', validate(schemas.roomIdSchema), asyncHandler(rooms.listReviews));
router.get('/rooms/:id/image', validate(schemas.roomIdSchema), asyncHandler(rooms.getImage));
router.put('/rooms/:id/image', requireAuth, requireRole('admin'), readImage, validate(schemas.roomImageSchema), asyncHandler(rooms.uploadImage));
router.delete('/rooms/:id/image', requireAuth, requireRole('admin'), validate(schemas.roomIdSchema), asyncHandler(rooms.removeImage));
router.get('/rooms/:id', validate(schemas.roomIdSchema), asyncHandler(rooms.getRoom));
router.post('/rooms', requireAuth, requireRole('admin'), validate(schemas.createRoomSchema), asyncHandler(rooms.createRoom));
router.put('/rooms/:id', requireAuth, requireRole('admin'), validate(schemas.updateRoomSchema), asyncHandler(rooms.updateRoom));
router.delete('/rooms/:id', requireAuth, requireRole('admin'), validate(schemas.roomIdSchema), asyncHandler(rooms.removeRoom));

module.exports = router;
