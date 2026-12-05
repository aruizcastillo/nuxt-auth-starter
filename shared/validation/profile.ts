import { z } from 'zod'

export const maxDisplayNameLength = 100

export const displayNameSchema = z.string().trim()
  .min(1, 'auth.errors.nameRequired')
  .max(maxDisplayNameLength, 'auth.errors.nameTooLong')

export const profileSchema = z.strictObject({ name: displayNameSchema })
