/*
 * Maintainable RBAC permission foundation.
 *
 * Roles map to explicit capability strings so routes check permissions (not hardcoded role names).
 * Future granular per-user grants or database-backed roles can plug directly into `getPermissionsForRole`
 * without rewriting endpoint handlers.
 */

export const ADMIN_ROLES = ['admin', 'super_admin'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_STATUSES = ['active', 'inactive', 'suspended'] as const;
export type AdminStatus = (typeof ADMIN_STATUSES)[number];

export const PERMISSIONS = [
  'dashboard:read',
  'store:read',
  'store:manage',
  'orders:read',
  'orders:manage',
  'hotels:read',
  'hotels:manage',
  'apartments:read',
  'apartments:manage',
  'admins:read',
  'admins:manage',
  'audit:read',
  'settings:read',
  'settings:manage'
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ROLE_PERMISSION_MAP: Record<AdminRole, readonly Permission[]> = {
  admin: ['dashboard:read', 'store:read', 'orders:read', 'hotels:read', 'apartments:read'],
  super_admin: [...PERMISSIONS]
};

export function getPermissionsForRole(role: AdminRole): readonly Permission[] {
  return ROLE_PERMISSION_MAP[role];
}

export function hasPermission(role: AdminRole, permission: Permission): boolean {
  return ROLE_PERMISSION_MAP[role].includes(permission);
}
