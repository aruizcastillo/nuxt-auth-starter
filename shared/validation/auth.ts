import { z } from 'zod'

export const minPasswordLength = 8
export const maxPasswordLength = 128

// Match Better Auth's String.length checks and preserve the original password.
const boundedPassword = z.string()
  .refine(password => password.length <= maxPasswordLength, 'auth.errors.passwordTooLong')

export const signInPasswordSchema = boundedPassword
  .refine(password => password.length > 0, 'auth.errors.passwordRequired')

export const newPasswordSchema = boundedPassword
  .refine(password => password.length >= minPasswordLength, 'auth.errors.passwordTooShort')
