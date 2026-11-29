import { z } from 'zod';

export const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
export const password = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(72, 'Use at most 72 characters')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/[0-9]/, 'Include at least one number');

export const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password').max(72) });
export const registerSchema = z
  .object({
    display_name: z.string().trim().min(1, 'Tell us your name').max(60),
    email,
    password,
    confirm: z.string(),
    timezone: z.string().max(64).optional(),
    terms: z.literal('on', { error: 'Please accept to continue' }),
  })
  .refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] });
export const forgotSchema = z.object({ email });
export const resetSchema = z
  .object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: 'Passwords do not match', path: ['confirm'] });
