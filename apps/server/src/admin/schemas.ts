import { z } from 'zod';
import { ADMIN_ROLES, ADMIN_STATUSES } from './permissions.js';
import { validatePasswordStrength } from './passwords.js';

const emailSchema = z
  .string()
  .trim()
  .min(3, 'Enter a valid email address.')
  .max(254, 'Email address is too long.')
  .email('Enter a valid email address.')
  .transform((value) => value.toLowerCase());

const strongPasswordSchema = z.string().superRefine((val, ctx) => {
  const err = validatePasswordStrength(val);
  if (err) ctx.addIssue({ code: 'custom', message: err });
});

export const adminLoginBody = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(128, 'Password is too long.')
});

export const createAdminUserBody = z.object({
  email: emailSchema,
  fullName: z.string().trim().min(2, 'Enter the administrator’s full name.').max(160),
  password: strongPasswordSchema,
  role: z.enum(ADMIN_ROLES).default('admin')
});

export const updateAdminUserBody = z
  .object({
    role: z.enum(ADMIN_ROLES).optional(),
    status: z.enum(ADMIN_STATUSES).optional(),
    fullName: z.string().trim().min(2).max(160).optional()
  })
  .refine((data) => data.role !== undefined || data.status !== undefined || data.fullName !== undefined, {
    message: 'Provide at least one field to update.'
  });

export const adminIdParams = z.object({
  id: z.string().uuid('Invalid administrator identifier.')
});

export const auditLogQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10000).default(0)
});

export type AdminLoginBody = z.infer<typeof adminLoginBody>;
export type CreateAdminUserBody = z.infer<typeof createAdminUserBody>;
export type UpdateAdminUserBody = z.infer<typeof updateAdminUserBody>;
export type AuditLogQuery = z.infer<typeof auditLogQuery>;
