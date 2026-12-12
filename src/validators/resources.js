const {
  z,
  looseObject,
  dateString,
  queryDate,
  queryGuests,
  queryText,
  stayDates,
  imageUrlSchema,
  moneySchema,
  todayISO,
} = require('./common');

const idParams = z.object({
  id: z.coerce.number().int().positive('Enter a valid id.'),
});

const searchRoomsSchema = z.object({
  body: looseObject,
  params: looseObject,
  query: z.object({
    checkIn: queryDate(),
    checkOut: queryDate(),
    guests: queryGuests(),
    type: queryText(80),
    amenity: z.any().optional().transform((value, ctx) => {
      if (value == null || value === '') return undefined;
      const names = (Array.isArray(value) ? value : [value])
        .map((item) => String(item).trim())
        .filter(Boolean);
      if (!names.length) return undefined;
      if (names.length > 8 || names.some((name) => name.length > 80)) {
        ctx.addIssue({ code: 'custom', message: 'Choose fewer features.' });
        return z.NEVER;
      }
      return names;
    }),
    includeUnavailable: queryText(10),
  }),
}).superRefine((value, ctx) => {
  stayDates(value.query.checkIn, value.query.checkOut, ctx);
});

const roomIdSchema = z.object({
  body: looseObject,
  query: looseObject,
  params: idParams,
});

// The body of a picture upload is raw bytes, checked in the controller.
const roomImageSchema = z.object({
  body: z.any(),
  query: looseObject,
  params: idParams,
});

const roomBody = z.object({
  roomNumber: z.string().trim().min(1, 'Enter a room number.').max(10, 'Enter a room number.'),
  roomTypeId: z.coerce.number().int().positive('Choose a room type.'),
  floor: z.coerce.number().int().min(0, 'Enter a valid floor.').max(200, 'Enter a valid floor.'),
  status: z.enum(['available', 'maintenance'], { error: 'Choose a valid room status.' }),
  imageUrl: imageUrlSchema.optional(),
});

const createRoomSchema = z.object({
  body: roomBody,
  query: looseObject,
  params: looseObject,
});

const updateRoomSchema = z.object({
  body: roomBody,
  query: looseObject,
  params: idParams,
});

const roomTypeBody = z.object({
  name: z.string().trim().min(1, 'Enter a room type name.').max(80, 'That name is too long.'),
  description: z.union([z.string(), z.null(), z.undefined()]).transform((value) => {
    if (value == null) {
      return null;
    }
    const trimmed = String(value).trim();
    return trimmed === '' ? null : trimmed;
  }).refine((value) => value == null || value.length <= 500, 'That description is too long.'),
  basePrice: moneySchema,
  capacity: z.coerce.number().int().positive('Enter a capacity of at least 1.').max(20, 'Enter a capacity of 20 or less.'),
});

const createRoomTypeSchema = z.object({
  body: roomTypeBody,
  query: looseObject,
  params: looseObject,
});

const updateRoomTypeSchema = z.object({
  body: roomTypeBody,
  query: looseObject,
  params: idParams,
});

const createBookingSchema = z.object({
  body: z.object({
    roomId: z.coerce.number().int().positive('Choose a room.'),
    checkIn: dateString,
    checkOut: dateString,
    guests: z.coerce.number().int().positive('Enter the number of guests.').max(20, 'Enter the number of guests.'),
  }),
  query: looseObject,
  params: looseObject,
}).superRefine((value, ctx) => {
  stayDates(value.body.checkIn, value.body.checkOut, ctx);
});

const bookingListSchema = z.object({
  body: looseObject,
  params: looseObject,
  query: z.object({
    status: z.any().optional().transform((value, ctx) => {
      if (value == null || String(value).trim() === '') {
        return undefined;
      }
      const status = String(value).trim();
      if (!['pending', 'confirmed', 'cancelled', 'completed'].includes(status)) {
        ctx.addIssue({ code: 'custom', message: 'Choose a valid booking status.' });
        return z.NEVER;
      }
      return status;
    }),
    date: queryDate(),
    guest: queryText(80),
  }),
}).superRefine((value, ctx) => {
  if (value.query.date && value.query.date < '1900-01-01') {
    ctx.addIssue({ code: 'custom', message: 'Enter a valid date.' });
  }
});

const bookingIdSchema = z.object({
  body: looseObject,
  query: looseObject,
  params: idParams,
});

const updateBookingSchema = z.object({
  body: z.object({
    checkIn: dateString.optional(),
    checkOut: dateString.optional(),
    guests: z.coerce.number().int().positive('Enter the number of guests.').max(20, 'Enter the number of guests.').optional(),
    status: z.enum(['pending', 'confirmed', 'cancelled', 'completed']).optional(),
  }).refine((body) => body.checkIn || body.checkOut || body.guests || body.status, 'Enter a change to save.'),
  query: looseObject,
  params: idParams,
}).superRefine((value, ctx) => {
  const { checkIn, checkOut } = value.body;
  if ((checkIn && !checkOut) || (!checkIn && checkOut)) {
    ctx.addIssue({ code: 'custom', message: 'Enter both a check-in and a check-out date.' });
  }
  if (checkIn && checkOut) {
    if (checkIn < todayISO()) {
      ctx.addIssue({ code: 'custom', message: 'Check-in cannot be in the past.' });
    }
    if (checkOut <= checkIn) {
      ctx.addIssue({ code: 'custom', message: 'Check-out must be after check-in.' });
    }
  }
});

const reviewSchema = z.object({
  body: z.object({
    rating: z.coerce.number().int().min(1, 'Choose a rating from 1 to 5.').max(5, 'Choose a rating from 1 to 5.'),
    comment: z.string().trim().min(1, 'Enter a short comment.').max(500, 'Keep the comment under 500 characters.'),
  }),
  query: looseObject,
  params: idParams,
});

const auditListSchema = z.object({
  body: looseObject,
  params: looseObject,
  query: z.object({
    limit: z.any().optional().transform((value, ctx) => {
      if (value == null || String(value).trim() === '') {
        return 50;
      }
      const limit = Number(value);
      if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
        ctx.addIssue({ code: 'custom', message: 'Enter a limit from 1 to 100.' });
        return z.NEVER;
      }
      return limit;
    }),
  }),
});

const paymentSchema = z.object({
  body: looseObject,
  query: looseObject,
  params: idParams,
});

const confirmPaymentSchema = z.object({
  body: z.object({
    sessionId: z.string().trim().regex(/^cs_test_[A-Za-z0-9_]+$/, 'This payment could not be confirmed.').max(255),
  }),
  query: looseObject,
  params: idParams,
});

module.exports = {
  searchRoomsSchema,
  roomIdSchema,
  roomImageSchema,
  createRoomSchema,
  updateRoomSchema,
  createRoomTypeSchema,
  updateRoomTypeSchema,
  createBookingSchema,
  bookingListSchema,
  bookingIdSchema,
  updateBookingSchema,
  paymentSchema,
  confirmPaymentSchema,
  reviewSchema,
  auditListSchema,
};
