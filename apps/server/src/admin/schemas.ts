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

const auditDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date.')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), 'Invalid date.');

export const auditLogQuery = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).max(100000).default(0),
    q: z.string().trim().max(120).optional(),
    actorId: z.string().uuid('Invalid administrator.').optional(),
    action: z.string().trim().regex(/^[a-z_.]{1,80}$/, 'Invalid action.').optional(),
    entityType: z.string().trim().regex(/^[a-z_]{1,64}$/, 'Invalid entity type.').optional(),
    entityId: z.string().trim().max(128).optional(),
    from: auditDate.optional(),
    to: auditDate.optional()
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, { message: 'The start date must be on or before the end date.', path: ['from'] });

export type AdminLoginBody = z.infer<typeof adminLoginBody>;
export type CreateAdminUserBody = z.infer<typeof createAdminUserBody>;
export type UpdateAdminUserBody = z.infer<typeof updateAdminUserBody>;
export type AuditLogQuery = z.infer<typeof auditLogQuery>;
