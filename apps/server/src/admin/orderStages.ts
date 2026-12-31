import { pool } from '../db/client.js';

/*
 * Operational view of an order, derived only from what the database records. The dashboard counts, order
 * filters, reports and exports all use these expressions, so their numbers always agree.
 *
 *   new          PENDING_REVIEW
 *   preparing    CONFIRMED, no handover recorded
 *   handed_over  CONFIRMED, handover recorded (the closest record to "dispatched")
 *   fulfilled    FULFILLED (closed by an administrator; the system does not track proof of delivery)
 *   cancelled    CANCELLED
 *
 * Every order is in exactly one stage. There is no "failed" status: a checkout that fails saves no order.
 */
export const ORDER_STAGES = ['new', 'preparing', 'handed_over', 'fulfilled', 'cancelled'] as const;
export type OrderStage = (typeof ORDER_STAGES)[number];

let tracked = false;

/** False until migration 0005 is applied: earlier databases have no handover columns or history. */
export async function hasFulfilmentTracking(): Promise<boolean> {
  if (!tracked) {
    const { rows } = await pool.query<{ ready: boolean }>("SELECT to_regclass('order_fulfilment_history') IS NOT NULL AS ready");
    tracked = rows[0].ready;
  }
  return tracked;
}

/** SQL for the stage of `orders o`. */
export const orderStageSql = (fulfilmentTracking: boolean) => `CASE o.status
  WHEN 'PENDING_REVIEW' THEN 'new'
  WHEN 'CONFIRMED' THEN ${fulfilmentTracking ? "CASE WHEN o.handover_status = 'RECORDED' THEN 'handed_over' ELSE 'preparing' END" : "'preparing'"}
  WHEN 'FULFILLED' THEN 'fulfilled'
  ELSE 'cancelled'
END`;

export const AWAITING_PAYMENT_SQL = "(o.payment_status = 'AWAITING_PAYMENT' AND o.status <> 'CANCELLED')";
/** Includes a cancelled order that was paid: it stays in this queue until the payment is refunded. */
export const PAID_TO_PROCESS_SQL = "(o.payment_status = 'PAID' AND o.status <> 'FULFILLED')";

/** Inclusive calendar-day range in UTC, for `YYYY-MM-DD` values. */
export function dateRangeSql(column: string, range: { from?: string; to?: string }, add: (value: unknown) => string): string[] {
  const where: string[] = [];
  if (range.from) where.push(`${column} >= (${add(range.from)}::date)::timestamp AT TIME ZONE 'UTC'`);
  if (range.to) where.push(`${column} < (${add(range.to)}::date + 1)::timestamp AT TIME ZONE 'UTC'`);
  return where;
}
