import { moneyLocale } from '@/lib/site';
import type { AdminActivityEntry, AdminRole, OrderStage, ReservationStatus } from './types';

export function formatMoney(amount: string, currency: string): string {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) return `${currency} ${amount}`;
  try {
    return new Intl.NumberFormat(moneyLocale(currency, 'en-GB'), {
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
    'admin.logout_everywhere': 'Signed out on every device',
    'admin.created': 'Administrator provisioned',
    'admin.role_changed': 'Role updated',
    'admin.status_changed': 'Account status updated',
    'admin.profile_updated': 'Profile updated',
    'admin.password.changed': 'Password changed',
    'admin.password.change_failed': 'Failed password change',
    'admin.password.reset': 'Password reset by a super admin',
    'admin.password.reset_failed': 'Failed password reset',
    'admin.password.reset_requested': 'Password reset link requested',
    'admin.password.reset_by_email': 'Password reset with an emailed link',
    'admin.password.recovered': 'Password recovered from the server',
    'settings.updated': 'Settings updated',
    'product.created': 'Product created',
    'product.updated': 'Product updated',
    'product.published': 'Product published',
    'product.unpublished': 'Product unpublished',
    'product.archived': 'Product archived',
    'product.unarchived': 'Product restored',
    'product.deleted': 'Product deleted',
    'product.image_added': 'Product image added',
    'product.image_removed': 'Product image removed',
    'product.image_uploaded': 'Product image uploaded',
    'product.image_replaced': 'Product image replaced',
    'product.image_updated': 'Image details updated',
    'product.images_reordered': 'Images reordered',
    'variant.created': 'Variant created',
    'variant.updated': 'Variant updated',
    'inventory.adjusted': 'Stock adjusted',
    'order.test_deleted': 'Test order deleted',
    'order.status_changed': 'Order status updated',
    'order.fulfilment_note_updated': 'Fulfilment note updated',
    'order.handover_recorded': 'Order handover recorded',
    'hotel.created': 'Hotel created',
    'hotel.updated': 'Hotel details updated',
    'hotel.published': 'Hotel published',
    'hotel.unpublished': 'Hotel unpublished',
    'hotel.room_type_created': 'Room category added',
    'hotel.room_type_updated': 'Room category updated',
    'hotel.room_type_deleted': 'Room category deleted',
    'hotel.image_added': 'Hotel image added',
    'hotel.image_uploaded': 'Hotel image uploaded',
    'hotel.image_updated': 'Hotel image details updated',
    'hotel.image_removed': 'Hotel image removed',
    'hotel.images_reordered': 'Hotel images reordered',
    'reservation.status_changed': 'Reservation status updated',
    'reservation.notes_updated': 'Reservation notes updated',
    'apartment.created': 'Apartment created',
    'apartment.updated': 'Apartment details updated',
    'apartment.published': 'Apartment published',
    'apartment.unpublished': 'Apartment unpublished',
    'apartment.image_added': 'Apartment image added',
    'apartment.image_uploaded': 'Apartment image uploaded',
    'apartment.image_updated': 'Apartment image details updated',
    'apartment.image_removed': 'Apartment image removed',
    'apartment.images_reordered': 'Apartment images reordered',
    'apartment_reservation.status_changed': 'Apartment request status updated',
    'apartment_reservation.notes_updated': 'Apartment request notes updated',
    'report.exported': 'Store records exported'
  };
  return labels[action] ?? action;
}

export function formatEntityType(entity: string): string {
  const map: Record<string, string> = {
    admin_user: 'Administrator',
    admin_session: 'Session',
    product: 'Product',
    product_image: 'Product image',
    product_variant: 'Variant',
    order: 'Order',
    hotel: 'Hotel',
    hotel_room_type: 'Room category',
    hotel_image: 'Hotel image',
    hotel_reservation: 'Reservation request',
    apartment: 'Apartment',
    apartment_image: 'Apartment image',
    apartment_reservation: 'Apartment request',
    settings: 'Settings',
    report: 'Report'
  };
  return map[entity] ?? entity.replace(/_/g, ' ');
}

export function formatStockReason(reason: string): string {
  const map: Record<string, string> = {
    restock: 'Restock',
    manual_correction: 'Manual correction',
    damaged: 'Damaged / write-off',
    returned: 'Customer return',
    order_cancelled: 'Order cancelled',
    other: 'Other'
  };
  return map[reason] ?? reason;
}

export function formatOptionValues(values: Record<string, string> | undefined | null): string {
  if (!values) return 'Default';
  const entries = Object.entries(values);
  if (entries.length === 0) return 'Default';
  return entries.map(([, v]) => v).join(' · ');
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120);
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

/** Every order is in exactly one of these. Defined by the API (orderStages.ts). */
export const ORDER_STAGE_OPTIONS: { value: OrderStage; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'preparing', label: 'Preparing' },
  { value: 'handed_over', label: 'Handed over' },
  { value: 'fulfilled', label: 'Fulfilled' },
  { value: 'cancelled', label: 'Cancelled' }
];

export function formatOrderStage(stage: OrderStage): string {
  return ORDER_STAGE_OPTIONS.find((option) => option.value === stage)?.label ?? stage;
}

export function orderStageTone(stage: OrderStage): 'pending' | 'neutral' | 'wine' | 'positive' | 'negative' {
  return ({ new: 'pending', preparing: 'wine', handed_over: 'neutral', fulfilled: 'positive', cancelled: 'negative' } as const)[stage];
}

export function formatActivity(entry: AdminActivityEntry): string {
  if (entry.type === 'handover') return `Handover recorded for ${entry.orderReference}`;
  if (entry.type === 'stock') {
    const units = entry.delta ?? 0;
    return `${entry.sku}: ${units > 0 ? '+' : ''}${units} unit${Math.abs(units) === 1 ? '' : 's'}${entry.orderReference ? ` from ${entry.orderReference}` : ''}`;
  }
  return entry.status === 'PENDING_REVIEW' ? `New order ${entry.orderReference}` : `${entry.orderReference}: ${formatOrderStatus(entry.status ?? '')}`;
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

/** One entry per non-empty line. */
export function linesToList(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export const RESERVATION_STATUS_OPTIONS: { value: ReservationStatus; label: string; tone: 'pending' | 'wine' | 'positive' | 'negative' | 'neutral' }[] = [
  { value: 'REQUESTED', label: 'New request', tone: 'pending' },
  { value: 'IN_REVIEW', label: 'In review', tone: 'wine' },
  { value: 'CONFIRMED', label: 'Confirmed', tone: 'positive' },
  { value: 'DECLINED', label: 'Declined', tone: 'negative' },
  { value: 'CANCELLED', label: 'Cancelled', tone: 'neutral' }
];
const reservationStatus = (status: ReservationStatus) => RESERVATION_STATUS_OPTIONS.find((option) => option.value === status)!;
export const reservationStatusLabel = (status: ReservationStatus) => reservationStatus(status).label;
export const reservationStatusTone = (status: ReservationStatus) => reservationStatus(status).tone;

/** Stay dates are calendar days, so they are never shifted into the reader's time zone. */
export function formatStay(checkIn: string, checkOut: string): string {
  const day = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const nights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86_400_000);
  return `${day.format(new Date(checkIn))} to ${day.format(new Date(checkOut))} (${nights} night${nights === 1 ? '' : 's'})`;
}
