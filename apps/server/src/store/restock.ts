import type { PoolClient } from 'pg';
import { ApiError } from '../lib/http.js';

/**
 * Puts back the units a cancelled order had reserved. The caller holds the order lock and its transaction.
 * One restock per variant (lines are aggregated), locked in a stable order to avoid deadlocks with concurrent
 * checkouts or adjustments. The partial unique index on (order_id, variant_id) guarantees this can never run
 * twice for the same order, even if a status check were bypassed.
 */
export async function restockOrder(client: PoolClient, order: { id: string; reference: string }, actor: { id: string | null; label: string }) {
  const restocked: { variantId: string; sku: string; delta: number; newQuantity: number }[] = [];
  const { rows } = await client.query<{ variant_id: string; product_id: string; sku: string; quantity: number }>(
    `SELECT oi.variant_id, min(oi.product_id::text)::uuid AS product_id, min(oi.sku) AS sku, sum(oi.quantity)::int AS quantity
       FROM order_items oi
      WHERE oi.order_id = $1
      GROUP BY oi.variant_id
      ORDER BY oi.variant_id`,
    [order.id]
  );
  for (const item of rows) {
    const variant = await client.query<{ stock_quantity: number }>('SELECT stock_quantity FROM product_variants WHERE id = $1 FOR UPDATE', [item.variant_id]);
    if (!variant.rows[0]) throw ApiError.conflict(`Variant ${item.sku} no longer exists; stock cannot be restored.`);
    const previous = variant.rows[0].stock_quantity;
    const next = previous + item.quantity;
    await client.query('UPDATE product_variants SET stock_quantity = $2 WHERE id = $1', [item.variant_id, next]);
    await client.query(
      `INSERT INTO stock_adjustments
         (variant_id, product_id, previous_quantity, new_quantity, delta, reason, note, actor_admin_id, actor_label, order_id)
       VALUES ($1, $2, $3, $4, $5, 'order_cancelled', $6, $7, $8, $9)`,
      [item.variant_id, item.product_id, previous, next, item.quantity, `Restocked from cancelled order ${order.reference}`, actor.id, actor.label, order.id]
    );
    restocked.push({ variantId: item.variant_id, sku: item.sku, delta: item.quantity, newQuantity: next });
  }
  return restocked;
}
