const { z, looseObject, emailSchema, nameSchema, passwordSchema } = require('./common');

const registerSchema = z.object({
  body: z.object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
    agreed: z.any().refine((value) => value === true, 'Agree to the Terms and the Privacy Policy.'),
  }),
  query: looseObject,
  params: looseObject,
});

const loginSchema = z.object({
  body: z.object({
    email: emailSchema,
    password: z.string().min(1, 'Enter your password.').max(72, 'Enter your password.'),
  }),
  query: looseObject,
  params: looseObject,
});

const forgotSchema = z.object({
  body: z.object({
    email: emailSchema,
  }),
  query: looseObject,
  params: looseObject,
});

const resetSchema = z.object({
  body: z.object({
    token: z.string().trim().regex(/^[a-f0-9]{64}$/, 'This reset link is invalid or has expired.'),
    password: passwordSchema,
  }),
  query: looseObject,
  params: looseObject,
});

module.exports = { registerSchema, loginSchema, forgotSchema, resetSchema };
