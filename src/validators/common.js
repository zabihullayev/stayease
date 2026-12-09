const { z } = require('zod');

const PASSWORD_MESSAGE = 'Password must be at least 8 characters and include an upper case letter, a lower case letter, and a number.';

function isRealDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function todayISO() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function blankToUndefined(value) {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

const dateString = z.string().trim().refine(isRealDate, 'Enter a valid date.');

const passwordSchema = z.string()
  .min(8, PASSWORD_MESSAGE)
  .max(72, 'Password must be at most 72 characters.')
  .refine((value) => /[a-z]/.test(value) && /[A-Z]/.test(value) && /[0-9]/.test(value), PASSWORD_MESSAGE);

const emailSchema = z.string()
  .trim()
  .min(1, 'Enter a valid email address.')
  .email('Enter a valid email address.')
  .max(255, 'Enter a valid email address.')
  .transform((value) => value.toLowerCase());

const nameSchema = z.string().trim().min(1, 'Enter your name.').max(80, 'Name is too long.');

const looseObject = z.looseObject({});

function queryDate() {
  return z.any().optional().transform((value, ctx) => {
    const date = blankToUndefined(value);
    if (date === undefined) {
      return undefined;
    }
    if (!isRealDate(date)) {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid date.' });
      return z.NEVER;
    }
    return date;
  });
}

function queryGuests() {
  return z.any().optional().transform((value, ctx) => {
    const raw = blankToUndefined(value);
    if (raw === undefined) {
      return undefined;
    }
    if (!/^\d+$/.test(raw)) {
      ctx.addIssue({ code: 'custom', message: 'Enter the number of guests.' });
      return z.NEVER;
    }
    const guests = Number(raw);
    if (guests < 1 || guests > 20) {
      ctx.addIssue({ code: 'custom', message: 'Enter the number of guests.' });
      return z.NEVER;
    }
    return guests;
  });
}

function queryText(max) {
  return z.any().optional().transform((value, ctx) => {
    const text = blankToUndefined(value);
    if (text === undefined) {
      return undefined;
    }
    if (text.length > max) {
      ctx.addIssue({ code: 'custom', message: 'That value is too long.' });
      return z.NEVER;
    }
    return text;
  });
}

function stayDates(checkIn, checkOut, ctx, pastMessage) {
  if ((checkIn && !checkOut) || (!checkIn && checkOut)) {
    ctx.addIssue({ code: 'custom', message: 'Enter both a check-in and a check-out date.' });
    return;
  }
  if (!checkIn || !checkOut) {
    return;
  }
  if (checkIn < todayISO()) {
    ctx.addIssue({ code: 'custom', message: pastMessage || 'Check-in cannot be in the past.' });
  }
  if (checkOut <= checkIn) {
    ctx.addIssue({ code: 'custom', message: 'Check-out must be after check-in.' });
  }
}

const imageUrlSchema = z.union([z.string(), z.null(), z.undefined()])
  .transform((value) => {
    if (value == null) {
      return null;
    }
    const trimmed = String(value).trim();
    return trimmed === '' ? null : trimmed;
  })
  .refine((value) => value == null || /^https?:\/\/\S+$/i.test(value), 'Enter an http or https image address.')
  .refine((value) => value == null || value.length <= 500, 'That image address is too long.');

const moneySchema = z.coerce.number()
  .positive('Enter a price greater than 0.')
  .max(99999999.99, 'Enter a smaller price.')
  .transform((value) => Math.round(value * 100) / 100);

module.exports = {
  z,
  looseObject,
  dateString,
  passwordSchema,
  emailSchema,
  nameSchema,
  queryDate,
  queryGuests,
  queryText,
  stayDates,
  imageUrlSchema,
  moneySchema,
  todayISO,
  isRealDate,
};
