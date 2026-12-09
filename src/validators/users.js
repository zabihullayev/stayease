const { z, looseObject, emailSchema, nameSchema, passwordSchema } = require('./common');

const updateProfileSchema = z.object({
  body: z.object({
    name: nameSchema,
    email: emailSchema,
    // Required by the controller only when the email address changes.
    currentPassword: z.string().max(72, 'Enter your current password.').optional(),
  }),
  query: looseObject,
  params: looseObject,
});

const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, 'Enter your current password.').max(72, 'Enter your current password.'),
    newPassword: passwordSchema,
  }),
  query: looseObject,
  params: looseObject,
});

const deleteAccountSchema = z.object({
  body: z.object({
    password: z.string().min(1, 'Enter your password.').max(72, 'Enter your password.'),
  }),
  query: looseObject,
  params: looseObject,
});

module.exports = { updateProfileSchema, changePasswordSchema, deleteAccountSchema };
