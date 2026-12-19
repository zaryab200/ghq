import { z } from 'zod';

export const id = z.coerce.number().int().positive();
export const idParams = z.object({ id });

export const password = z.string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password is too long')
  .regex(/[A-Za-z]/, 'Password must contain a letter')
  .regex(/[0-9]/, 'Password must contain a number');

export const phone = z.string().trim()
  .regex(/^\+?[0-9\s-]{7,20}$/, 'Enter a valid phone number')
  .optional().or(z.literal('').transform(() => undefined));

export const optionalText = (max) =>
  z.string().trim().max(max).optional().nullable().transform((v) => (v ? v : null));

export const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};
