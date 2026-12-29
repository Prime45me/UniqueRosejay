import { pool } from '../db/client.js';
import { toCsv } from '../lib/csv.js';
import { ApiError } from '../lib/http.js';
import { LOW_STOCK_THRESHOLD, stockStatus, stockStatusSql } from '../store/catalogue.js';
import { recordAuditLog } from './audit.js';
import type { AuthenticatedAdmin } from './auth.js';
import {
  AWAITING_PAYMENT_SQL,
  PAID_TO_PROCESS_SQL,
  dateRangeSql,
  hasFulfilmentTracking,
  orderStageSql,
  type OrderStage
} from './orderStages.js';
import { hasPermission } from './permissions.js';
import { listAdminInventory, listAdminOrders, listAdminProducts } from './storeOps.js';
import type { AdminProductListQuery, InventoryListQuery, OrderExportQuery, ReportQuery } from './storeOpsSchemas.js';

/*
 * Operational figures for the dashboard, the Reports page and CSV exports.
 *
 * No figure here is revenue. Order values are what customers asked for: no payment provider is connected
 * and nothing verifies a payment, so `payment_status` is reported as recorded and never totalled as income.
 */

// ---- Dashboard ------------------------------------------------------------------------------

export async function getOrderPipeline() {
  const stage = orderStageSql(await hasFulfilmentTracking());
  const { rows } = await pool.query<Record<OrderStage | 'total' | 'awaiting_payment' | 'paid_to_process' | 'demo', number>>(`
    SELECT count(*)::int AS total,
           count(*) FILTER (WHERE s.stage = 'new')::int AS new,
           count(*) FILTER (WHERE s.stage = 'preparing')::int AS preparing,
           count(*) FILTER (WHERE s.stage = 'handed_over')::int AS handed_over,
           count(*) FILTER (WHERE s.stage = 'fulfilled')::int AS fulfilled,
           count(*) FILTER (WHERE s.stage = 'cancelled')::int AS cancelled,
           count(*) FILTER (WHERE ${AWAITING_PAYMENT_SQL})::int AS awaiting_payment,
           count(*) FILTER (WHERE ${PAID_TO_PROCESS_SQL})::int AS paid_to_process,
           count(*) FILTER (WHERE o.contains_demo_items)::int AS demo
      FROM orders o CROSS JOIN LATERAL (SELECT ${stage} AS stage) s
  `);
  return rows[0];
}

/** Stock levels of what can be sold: active variants of products that are not archived. */
export async function getStockLevels() {
  const [variants, products] = await Promise.all([
    pool.query<{ total: number; in_stock: number; low_stock: number; out_of_stock: number; total_units: number }>(`
      SELECT count(*)::int AS total,
             count(*) FILTER (WHERE s.level = 'in_stock')::int AS in_stock,
             count(*) FILTER (WHERE s.level = 'low_stock')::int AS low_stock,
             count(*) FILTER (WHERE s.level = 'out_of_stock')::int AS out_of_stock,
             COALESCE(sum(v.stock_quantity), 0)::int AS total_units
        FROM product_variants v
        JOIN products p ON p.id = v.product_id AND p.archived_at IS NULL
        CROSS JOIN LATERAL (SELECT ${stockStatusSql('v.stock_quantity')} AS level) s
       WHERE v.is_active
    `),
    pool.query<{ low_stock: number; out_of_stock: number }>(`
      SELECT count(*) FILTER (WHERE level = 'low_stock')::int AS low_stock,
             count(*) FILTER (WHERE level = 'out_of_stock')::int AS out_of_stock
        FROM (
          SELECT ${stockStatusSql('COALESCE(sum(v.stock_quantity), 0)')} AS level
            FROM products p LEFT JOIN product_variants v ON v.product_id = p.id AND v.is_active
           WHERE p.archived_at IS NULL
           GROUP BY p.id
        ) levels
    `)
  ]);
  const v = variants.rows[0];
  return {
    variants: { total: v.total, inStock: v.in_stock, lowStock: v.low_stock, outOfStock: v.out_of_stock, totalUnits: v.total_units },
    products: { lowStock: products.rows[0].low_stock, outOfStock: products.rows[0].out_of_stock }
  };
}

/** The variants that need attention first: published before draft, emptiest first. */
export async function getStockAlerts(limit = 8) {
  const { rows } = await pool.query<{
    variant_id: string;
    product_id: string;
    product_name: string;
    sku: string;
    option_values: Record<string, string>;
    stock_quantity: number;
    is_published: boolean;
  }>(
    `SELECT v.id AS variant_id, p.id AS product_id, p.name AS product_name, v.sku, v.option_values, v.stock_quantity, p.is_published
       FROM product_variants v JOIN products p ON p.id = v.product_id
      WHERE v.is_active AND p.archived_at IS NULL AND v.stock_quantity <= $1
      ORDER BY p.is_published DESC, v.stock_quantity, p.name, v.sku
      LIMIT $2`,
    [LOW_STOCK_THRESHOLD, limit]
  );
  return rows.map((r) => ({
    variantId: r.variant_id,
    productId: r.product_id,
    productName: r.product_name,
    sku: r.sku,
    optionValues: r.option_values,
    stockQuantity: r.stock_quantity,
    stockStatus: stockStatus(r.stock_quantity),
    isPublished: r.is_published
  }));
}

/**
 * Latest order and stock events. Built from records every administrator may already open (order history and
 * stock history), so it reveals nothing from the restricted audit log. Free-text notes are left out.
 */
export async function getRecentStoreActivity(limit = 10) {
  const handovers = (await hasFulfilmentTracking())
    ? `UNION ALL
       (SELECT 'handover-' || h.id, 'handover', o.reference, NULL, NULL, NULL, NULL, h.actor_label, h.created_at
          FROM order_fulfilment_history h JOIN orders o ON o.id = h.order_id
         WHERE h.activity_type = 'HANDOVER_RECORDED'
         ORDER BY h.created_at DESC, h.id DESC LIMIT $1)`
    : '';
  const { rows } = await pool.query<{
    id: string;
    type: 'order_status' | 'handover' | 'stock';
    reference: string | null;
    status: string | null;
    sku: string | null;
    product_id: string | null;
    delta: number | null;
    actor: string;
    created_at: Date;
  }>(
    `SELECT * FROM (
       (SELECT 'order-' || h.id AS id, 'order_status' AS type, o.reference, h.status, NULL::text AS sku,
               NULL::uuid AS product_id, NULL::int AS delta, h.changed_by AS actor, h.created_at
          FROM order_status_history h JOIN orders o ON o.id = h.order_id
         ORDER BY h.created_at DESC, h.id DESC LIMIT $1)
       UNION ALL
       (SELECT 'stock-' || sa.id, 'stock', o.reference, NULL, v.sku, sa.product_id, sa.delta, sa.actor_label, sa.created_at
          FROM stock_adjustments sa
          JOIN product_variants v ON v.id = sa.variant_id
          LEFT JOIN orders o ON o.id = sa.order_id
         ORDER BY sa.created_at DESC, sa.id DESC LIMIT $1)
       ${handovers}
     ) activity
     ORDER BY created_at DESC, id DESC
     LIMIT $1`,
    [limit]
  );
  return rows.map((r) => ({
    id: r.id,
    type: r.type,
    orderReference: r.reference,
    status: r.status,
    sku: r.sku,
    productId: r.product_id,
    delta: r.delta,
    actorLabel: r.actor,
    createdAt: r.created_at.toISOString()
  }));
}

// ---- Reports --------------------------------------------------------------------------------

export async function getStoreReport(range: ReportQuery) {
  const tracking = await hasFulfilmentTracking();
  const params: unknown[] = [];
  const add = (value: unknown) => `$${params.push(value)}`;
  const orderRange = dateRangeSql('o.created_at', range, add);
  // The same two values, so the same parameters, on another column.
  const stockRange = orderRange.map((sql) => sql.replace('o.created_at', 'sa.created_at'));
  const where = (conditions: string[]) => (conditions.length ? `WHERE ${conditions.join(' AND ')}` : '');

  const [stages, payments, values, topProducts, movements, catalogue, stock] = await Promise.all([
    pool.query<{ stage: OrderStage; count: number }>(
      `SELECT ${orderStageSql(tracking)} AS stage, count(*)::int AS count FROM orders o ${where(orderRange)} GROUP BY 1`,
      params
    ),
    pool.query<{ payment_status: string; count: number }>(
      `SELECT o.payment_status, count(*)::int AS count FROM orders o ${where(orderRange)} GROUP BY 1 ORDER BY 1`,
      params
    ),
    pool.query<{ currency: string; is_demo: boolean; open_orders: number; requested: string; cancelled_orders: number; cancelled: string }>(
      `SELECT o.currency, o.contains_demo_items AS is_demo,
              count(*) FILTER (WHERE o.status <> 'CANCELLED')::int AS open_orders,
              COALESCE(sum(o.items_subtotal) FILTER (WHERE o.status <> 'CANCELLED'), 0)::text AS requested,
              count(*) FILTER (WHERE o.status = 'CANCELLED')::int AS cancelled_orders,
              COALESCE(sum(o.items_subtotal) FILTER (WHERE o.status = 'CANCELLED'), 0)::text AS cancelled
         FROM orders o ${where(orderRange)}
        GROUP BY 1, 2 ORDER BY 2, 1`,
      params
    ),
    pool.query<{ product_id: string; name: string; is_demo: boolean; units: number; orders: number }>(
      `SELECT p.id AS product_id, p.name, p.is_demo, sum(oi.quantity)::int AS units, count(DISTINCT o.id)::int AS orders
         FROM order_items oi JOIN orders o ON o.id = oi.order_id JOIN products p ON p.id = oi.product_id
         ${where([...orderRange, "o.status <> 'CANCELLED'"])}
        GROUP BY p.id ORDER BY units DESC, p.name LIMIT 10`,
      params
    ),
    pool.query<{ reason: string; entries: number; added: number; removed: number }>(
      `SELECT sa.reason, count(*)::int AS entries,
              COALESCE(sum(sa.delta) FILTER (WHERE sa.delta > 0), 0)::int AS added,
              COALESCE(-sum(sa.delta) FILTER (WHERE sa.delta < 0), 0)::int AS removed
         FROM stock_adjustments sa ${where(stockRange)}
        GROUP BY 1 ORDER BY 1`,
      params
    ),
    pool.query<{ published: number; drafts: number; archived: number }>(
      `SELECT count(*) FILTER (WHERE is_published AND archived_at IS NULL)::int AS published,
              count(*) FILTER (WHERE NOT is_published AND archived_at IS NULL)::int AS drafts,
              count(*) FILTER (WHERE archived_at IS NOT NULL)::int AS archived
         FROM products`
    ),
    getStockLevels()
  ]);

  const byStage: Record<OrderStage, number> = { new: 0, preparing: 0, handed_over: 0, fulfilled: 0, cancelled: 0 };
  for (const row of stages.rows) byStage[row.stage] = row.count;

  return {
    range: { from: range.from ?? null, to: range.to ?? null, timeZone: 'UTC' },
    orders: {
      total: Object.values(byStage).reduce((sum, count) => sum + count, 0),
      byStage,
      byPaymentStatus: payments.rows.map((r) => ({ paymentStatus: r.payment_status, count: r.count })),
      requestedValues: values.rows.map((r) => ({
        currency: r.currency.trim(),
        isDemo: r.is_demo,
        orderCount: r.open_orders,
        amount: r.requested,
        cancelledCount: r.cancelled_orders,
        cancelledAmount: r.cancelled
      })),
      /** Never a number while no payment can be verified. */
      verifiedRevenue: null
    },
    topProducts: topProducts.rows.map((r) => ({ productId: r.product_id, name: r.name, isDemo: r.is_demo, units: r.units, orders: r.orders })),
    stockMovements: movements.rows,
    /** Current position, not limited to the date range. */
    inventory: { catalogue: catalogue.rows[0], ...stock, lowStockThreshold: LOW_STOCK_THRESHOLD },
    generatedAt: new Date().toISOString()
  };
}

// ---- CSV exports ----------------------------------------------------------------------------

export const MAX_EXPORT_ROWS = 10_000;

/** Exports reuse the on-screen list queries, so a file always holds exactly what its filters show. */
const everything = { page: 1, pageSize: MAX_EXPORT_ROWS };

type ExportKind = 'orders' | 'inventory' | 'products';

/** Refuses to cut a file short, and records the export before anything leaves the server. */
async function finishExport(
  actor: AuthenticatedAdmin,
  kind: ExportKind,
  total: number,
  filters: Record<string, unknown>,
  ipAddress: string | null
) {
  if (total > MAX_EXPORT_ROWS) {
    throw ApiError.badRequest(`This export has ${total} rows; the limit is ${MAX_EXPORT_ROWS}. Narrow the filters and try again.`);
  }
  // A search term can be a customer's name or email, so only the fact that one was used is recorded.
  const { q, ...rest } = filters;
  await recordAuditLog({
    actorAdminId: actor.id,
    actorLabel: actor.email,
    action: 'report.exported',
    entityType: 'report',
    entityId: kind,
    metadata: { rows: total, filters: { ...rest, searched: Boolean(q) } },
    ipAddress
  });
  return `urj-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
}

const options = (values: Record<string, string>) => Object.values(values).join(' / ');

export async function exportOrders(actor: AuthenticatedAdmin, query: OrderExportQuery, ipAddress: string | null) {
  const withCustomer = query.includeCustomer === 'true';
  if (withCustomer && !hasPermission(actor.role, 'orders:manage')) {
    throw ApiError.forbidden('Only a super admin can export customer contact details.');
  }
  const { items, meta } = await listAdminOrders({ ...query, ...everything });
  const { page: _page, pageSize: _pageSize, ...filters } = query;
  const filename = await finishExport(actor, 'orders', meta.total, filters, ipAddress);
  const csv = toCsv(
    [
      'Reference', 'Submitted (UTC)', 'Status', 'Stage', 'Payment status', 'Handover recorded (UTC)', 'Fulfilment method', 'Country',
      'Units', 'Items', 'Currency', 'Items subtotal (requested)', 'Delivery charge', 'Tax', 'Contains demo items',
      ...(withCustomer ? ['Customer name', 'Customer email', 'Customer phone'] : [])
    ],
    items.map((o) => [
      o.reference, o.createdAt, o.status, o.stage, o.paymentStatus, o.handoverAt, o.fulfilmentLabel, o.countryCode,
      o.itemCount, o.itemsSummary, o.currency, o.itemsSubtotal, o.fulfilmentCharge, o.taxAmount, o.containsDemoItems,
      ...(withCustomer ? [o.contactName, o.contactEmail, o.contactPhone] : [])
    ])
  );
  return { filename, csv };
}

export async function exportInventory(actor: AuthenticatedAdmin, query: InventoryListQuery, ipAddress: string | null) {
  const { items, meta } = await listAdminInventory({ ...query, ...everything });
  const { page: _page, pageSize: _pageSize, ...filters } = query;
  const filename = await finishExport(actor, 'inventory', meta.total, filters, ipAddress);
  const csv = toCsv(
    ['SKU', 'Product', 'Options', 'Category', 'Product state', 'Variant active', 'Units', 'Stock level', 'Currency', 'Unit price', 'Last updated (UTC)'],
    items.map((i) => [
      i.sku, i.productName, options(i.optionValues), i.categoryName, i.archivedAt ? 'Archived' : i.isPublished ? 'Published' : 'Draft',
      i.isActive, i.stockQuantity, i.stockStatus, i.currency, i.effectivePrice, i.updatedAt
    ])
  );
  return { filename, csv };
}

export async function exportProducts(actor: AuthenticatedAdmin, query: AdminProductListQuery, ipAddress: string | null) {
  const { items, meta } = await listAdminProducts({ ...query, ...everything });
  const { page: _page, pageSize: _pageSize, ...filters } = query;
  const filename = await finishExport(actor, 'products', meta.total, filters, ipAddress);
  const csv = toCsv(
    ['Product', 'Slug', 'Group', 'Category', 'State', 'Demo', 'Variants', 'Active variants', 'Units', 'Stock level', 'Currency', 'Base price', 'Last updated (UTC)'],
    items.map((p) => [
      p.name, p.slug, p.groupName, p.categoryName, p.archivedAt ? 'Archived' : p.isPublished ? 'Published' : 'Draft', p.isDemo,
      p.variantCount, p.activeVariantCount, p.stockUnits, p.stockStatus, p.currency, p.basePrice, p.updatedAt
    ])
  );
  return { filename, csv };
}
