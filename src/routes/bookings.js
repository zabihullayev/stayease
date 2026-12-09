const express = require('express');
const asyncHandler = require('../middleware/asyncHandler');
const validate = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/requireAuth');
const schemas = require('../validators/resources');
const bookings = require('../controllers/bookingsController');

const router = express.Router();

router.get('/my', requireAuth, asyncHandler(bookings.mine));
router.get('/', requireAuth, requireRole('admin'), validate(schemas.bookingListSchema), asyncHandler(bookings.list));
router.post('/', requireAuth, validate(schemas.createBookingSchema), asyncHandler(bookings.create));
router.put('/:id', requireAuth, validate(schemas.updateBookingSchema), asyncHandler(bookings.update));
router.delete('/:id', requireAuth, validate(schemas.bookingIdSchema), asyncHandler(bookings.cancel));
router.post('/:id/payment/confirm', requireAuth, validate(schemas.confirmPaymentSchema), asyncHandler(bookings.confirmPayment));
router.post('/:id/payment', requireAuth, validate(schemas.paymentSchema), asyncHandler(bookings.pay));
router.post('/:id/review', requireAuth, validate(schemas.reviewSchema), asyncHandler(bookings.review));

module.exports = router;
