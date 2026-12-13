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

module.exports = { registerSchema, loginSchema };
