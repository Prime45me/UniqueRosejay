import type { AdminRole } from './types';

export function formatMoney(amount: string, currency: string): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return `${currency} ${amount}`;
  try {
    return new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(numeric);
  } catch {
    return `${currency} ${numeric.toFixed(2)}`;
  }
}

export function formatDateTime(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

export function formatDateShort(iso: string | null): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(date);
}

export function formatRole(role: AdminRole): string {
  return role === 'super_admin' ? 'Super Admin' : 'Admin';
}

export function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'UR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function formatAuditAction(action: string): string {
  const labels: Record<string, string> = {
    'admin.login.succeeded': 'Signed in',
    'admin.login.failed': 'Failed sign-in attempt',
    'admin.logout': 'Signed out',
    'admin.created': 'Administrator provisioned',
    'admin.role_changed': 'Role updated',
    'admin.status_changed': 'Account status updated',
    'admin.profile_updated': 'Profile updated',
    'settings.updated': 'Settings updated'
  };
  return labels[action] ?? action;
}

export function formatOrderStatus(status: string): string {
  const map: Record<string, string> = {
    PENDING_REVIEW: 'Pending review',
    CONFIRMED: 'Confirmed',
    FULFILLED: 'Fulfilled',
    CANCELLED: 'Cancelled'
  };
  return map[status] ?? status;
}

export function formatPaymentStatus(status: string): string {
  const map: Record<string, string> = {
    NOT_REQUESTED: 'Not requested',
    AWAITING_PAYMENT: 'Awaiting payment',
    PAID: 'Paid',
    REFUNDED: 'Refunded'
  };
  return map[status] ?? status;
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] || fullName;
}
