import { z } from 'zod'

export const maxDisplayNameLength = 100

export const profileSchema = z.strictObject({
  name: z.string().trim()
    .min(1, 'auth.errors.nameRequired')
    .max(maxDisplayNameLength, 'account.nameTooLong'),
})
