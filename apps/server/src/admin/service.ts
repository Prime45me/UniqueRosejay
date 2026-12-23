import { pool } from '../db/client.js';
import { ApiError } from '../lib/http.js';
import { recordAuditLog, redactAuditMetadata } from './audit.js';
import type { AuthenticatedAdmin } from './auth.js';
import { hashPassword } from './passwords.js';
import { hasPermission, type AdminRole, type AdminStatus } from './permissions.js';
import type { AuditLogQuery, CreateAdminUserBody, UpdateAdminUserBody } from './schemas.js';

/*
 * Administrative query & command services.
 * All metrics are derived strictly from live PostgreSQL records — never fabricated.
 */

export async function getAdminOverview(actor: AuthenticatedAdmin) {
  const [productStats, variantStats, categoryStats, orderStats, currencyTotals, recentOrders, catalogueSnapshot, cartStats, fulfilmentStats] =
    await Promise.all([
      pool.query<{ total: number; published: number; drafts: number; archived: number; demo_count: number }>(`
        SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE is_published AND archived_at IS NULL)::int AS published,
          count(*) FILTER (WHERE NOT is_published AND archived_at IS NULL)::int AS drafts,
          count(*) FILTER (WHERE archived_at IS NOT NULL)::int AS archived,
          count(*) FILTER (WHERE is_demo)::int AS demo_count
        FROM products
      `),
      pool.query<{ total: number; in_stock: number; low_stock: number; out_of_stock: number; total_units: number }>(`
        SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE stock_quantity > 3)::int AS in_stock,
          count(*) FILTER (WHERE stock_quantity BETWEEN 1 AND 3)::int AS low_stock,
          count(*) FILTER (WHERE stock_quantity = 0)::int AS out_of_stock,
          COALESCE(sum(stock_quantity), 0)::int AS total_units
        FROM product_variants
      `),
      pool.query<{ groups: number; leaf: number }>(`
        SELECT
          count(*) FILTER (WHERE parent_id IS NULL)::int AS groups,
          count(*) FILTER (WHERE parent_id IS NOT NULL)::int AS leaf
        FROM product_categories
        WHERE is_active
      `),
      pool.query<{
        total: number;
        pending_review: number;
        confirmed: number;
        fulfilled: number;
        cancelled: number;
        demo_orders: number;
      }>(`
        SELECT
          count(*)::int AS total,
          count(*) FILTER (WHERE status = 'PENDING_REVIEW')::int AS pending_review,
          count(*) FILTER (WHERE status = 'CONFIRMED')::int AS confirmed,
          count(*) FILTER (WHERE status = 'FULFILLED')::int AS fulfilled,
          count(*) FILTER (WHERE status = 'CANCELLED')::int AS cancelled,
          count(*) FILTER (WHERE contains_demo_items)::int AS demo_orders
        FROM orders
      `),
      pool.query<{ currency: string; subtotal: string; order_count: number; all_demo: boolean }>(`
        SELECT
          currency,
          sum(items_subtotal)::text AS subtotal,
          count(*)::int AS order_count,
          bool_and(contains_demo_items) AS all_demo
        FROM orders
        GROUP BY currency
        ORDER BY currency
      `),
      pool.query<{
        reference: string;
        contact_name: string;
        status: string;
        payment_status: string;
        currency: string;
        items_subtotal: string;
        fulfilment_method: string;
        country_code: string | null;
        contains_demo_items: boolean;
        item_count: number;
        created_at: Date;
      }>(`
        SELECT
          o.reference,
          o.contact_name,
          o.status,
          o.payment_status,
          o.currency,
          o.items_subtotal::text,
          o.fulfilment_method,
          o.country_code,
          o.contains_demo_items,
          COALESCE(sum(oi.quantity), 0)::int AS item_count,
          o.created_at
        FROM orders o
        LEFT JOIN order_items oi ON oi.order_id = o.id
        GROUP BY o.id
        ORDER BY o.created_at DESC
        LIMIT 8
      `),
      pool.query<{
        id: string;
        slug: string;
        name: string;
        category_name: string;
        currency: string;
        base_price: string;
        is_published: boolean;
        is_demo: boolean;
        variant_count: number;
        stock_units: number;
      }>(`
        SELECT
          p.id,
          p.slug,
          p.name,
          c.name AS category_name,
          p.currency,
          p.base_price::text,
          p.is_published,
          p.is_demo,
          count(v.id)::int AS variant_count,
          COALESCE(sum(v.stock_quantity), 0)::int AS stock_units
        FROM products p
        JOIN product_categories c ON c.id = p.category_id
        LEFT JOIN product_variants v ON v.product_id = p.id
        GROUP BY p.id, c.name
        ORDER BY p.is_published DESC, p.sort_order ASC, p.name ASC
        LIMIT 6
      `),
      pool.query<{ active_carts: number; carts_with_items: number }>(`
        SELECT
          count(*) FILTER (WHERE expires_at > now())::int AS active_carts,
          count(*) FILTER (
            WHERE expires_at > now()
              AND EXISTS (SELECT 1 FROM cart_items ci WHERE ci.cart_id = carts.id)
          )::int AS carts_with_items
        FROM carts
      `),
      pool.query<{ enabled: number }>(`
        SELECT count(*)::int AS enabled FROM fulfilment_methods WHERE is_enabled
      `)
    ]);

  const canReadAudit = hasPermission(actor.role, 'audit:read');
  const recentAudit = canReadAudit
    ? (
        await pool.query<{
          id: string;
          actor_label: string;
          action: string;
          entity_type: string;
          entity_id: string | null;
          metadata: Record<string, unknown>;
          created_at: Date;
        }>(`
          SELECT id::text, actor_label, action, entity_type, entity_id, metadata, created_at
          FROM admin_audit_logs
          ORDER BY created_at DESC
          LIMIT 8
        `)
      ).rows.map((row) => ({
        id: row.id,
        actorLabel: row.actor_label,
        action: row.action,
        entityType: row.entity_type,
        entityId: row.entity_id,
        metadata: row.metadata,
        createdAt: row.created_at.toISOString()
      }))
    : [];

  return {
    store: {
      products: {
        total: productStats.rows[0].total,
        published: productStats.rows[0].published,
        drafts: productStats.rows[0].drafts,
        archived: productStats.rows[0].archived,
        demoCount: productStats.rows[0].demo_count
      },
      variants: {
        total: variantStats.rows[0].total,
        inStock: variantStats.rows[0].in_stock,
        lowStock: variantStats.rows[0].low_stock,
        outOfStock: variantStats.rows[0].out_of_stock,
        totalUnits: variantStats.rows[0].total_units
      },
      categories: categoryStats.rows[0],
      carts: {
        activeCarts: cartStats.rows[0].active_carts,
        cartsWithItems: cartStats.rows[0].carts_with_items
      },
      fulfilmentMethodsEnabled: fulfilmentStats.rows[0].enabled,
      orders: {
        total: orderStats.rows[0].total,
        pendingReview: orderStats.rows[0].pending_review,
        confirmed: orderStats.rows[0].confirmed,
        fulfilled: orderStats.rows[0].fulfilled,
        cancelled: orderStats.rows[0].cancelled,
        demoOrders: orderStats.rows[0].demo_orders,
        requestedSubtotalsByCurrency: currencyTotals.rows.map((r) => ({
          currency: r.currency,
          amount: r.subtotal,
          orderCount: r.order_count,
          containsOnlyDemo: r.all_demo
        }))
      }
    },
    recentOrders: recentOrders.rows.map((row) => ({
      reference: row.reference,
      contactName: row.contact_name,
      status: row.status,
      paymentStatus: row.payment_status,
      currency: row.currency,
      itemsSubtotal: row.items_subtotal,
      fulfilmentMethod: row.fulfilment_method,
      countryCode: row.country_code,
      containsDemoItems: row.contains_demo_items,
      itemCount: row.item_count,
      createdAt: row.created_at.toISOString()
    })),
    catalogueSnapshot: catalogueSnapshot.rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      categoryName: row.category_name,
      currency: row.currency,
      basePrice: row.base_price,
      isPublished: row.is_published,
      isDemo: row.is_demo,
      variantCount: row.variant_count,
      stockUnits: row.stock_units
    })),
    divisions: [
      {
        key: 'store',
        name: 'Store & Commerce',
        operationalStatus: 'demo_catalogue',
        label: 'Live demo catalogue & order requests',
        summary: 'PostgreSQL-backed catalogue, carts and order requests. No live payment processing enabled.'
      },
      {
        key: 'hotels',
        name: 'Hotels',
        operationalStatus: 'showcase_only',
        label: 'Showcase only',
        summary: 'Public editorial showcase is live. Reservation schema and booking operations are not yet built.'
      },
      {
        key: 'apartments',
        name: 'Apartments',
        operationalStatus: 'showcase_only',
        label: 'Showcase only',
        summary: 'Public residence showcase is live. Tenancy, availability and enquiry workflows are not yet built.'
      }
    ],
    auditAccess: canReadAudit,
    recentAudit,
    generatedAt: new Date().toISOString()
  };
}

export async function getAdminStoreSummary() {
  const [products, orders, fulfilmentMethods] = await Promise.all([
    pool.query<{
      id: string;
      slug: string;
      name: string;
      category_name: string;
      group_name: string | null;
      currency: string;
      base_price: string;
      is_published: boolean;
      is_demo: boolean;
      variant_count: number;
      stock_units: number;
      updated_at: Date;
    }>(`
      SELECT
        p.id,
        p.slug,
        p.name,
        c.name AS category_name,
        gp.name AS group_name,
        p.currency,
        p.base_price::text,
        p.is_published,
        p.is_demo,
        count(v.id)::int AS variant_count,
        COALESCE(sum(v.stock_quantity), 0)::int AS stock_units,
        p.updated_at
      FROM products p
      JOIN product_categories c ON c.id = p.category_id
      LEFT JOIN product_categories gp ON gp.id = c.parent_id
      LEFT JOIN product_variants v ON v.product_id = p.id
      GROUP BY p.id, c.name, gp.name
      ORDER BY p.is_published DESC, p.sort_order ASC, p.name ASC
    `),
    pool.query<{
      reference: string;
      contact_name: string;
      contact_email: string;
      status: string;
      payment_status: string;
      currency: string;
      items_subtotal: string;
      fulfilment_method: string;
      country_code: string | null;
      contains_demo_items: boolean;
      item_count: number;
      created_at: Date;
    }>(`
      SELECT
        o.reference,
        o.contact_name,
        o.contact_email,
        o.status,
        o.payment_status,
        o.currency,
        o.items_subtotal::text,
        o.fulfilment_method,
        o.country_code,
        o.contains_demo_items,
        COALESCE(sum(oi.quantity), 0)::int AS item_count,
        o.created_at
      FROM orders o
      LEFT JOIN order_items oi ON oi.order_id = o.id
      GROUP BY o.id
      ORDER BY o.created_at DESC
      LIMIT 50
    `),
    pool.query<{ code: string; label: string; requires_address: boolean; is_enabled: boolean }>(`
      SELECT code, label, requires_address, is_enabled FROM fulfilment_methods ORDER BY sort_order, code
    `)
  ]);

  return {
    products: products.rows.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      categoryName: p.category_name,
      groupName: p.group_name,
      currency: p.currency,
      basePrice: p.base_price,
      isPublished: p.is_published,
      isDemo: p.is_demo,
      variantCount: p.variant_count,
      stockUnits: p.stock_units,
      updatedAt: p.updated_at.toISOString()
    })),
    orders: orders.rows.map((o) => ({
      reference: o.reference,
      contactName: o.contact_name,
      contactEmail: o.contact_email,
      status: o.status,
      paymentStatus: o.payment_status,
      currency: o.currency,
      itemsSubtotal: o.items_subtotal,
      fulfilmentMethod: o.fulfilment_method,
      countryCode: o.country_code,
      containsDemoItems: o.contains_demo_items,
      itemCount: o.item_count,
      createdAt: o.created_at.toISOString()
    })),
    fulfilmentMethods: fulfilmentMethods.rows.map((f) => ({
      code: f.code,
      label: f.label,
      requiresAddress: f.requires_address,
      isEnabled: f.is_enabled
    }))
  };
}

export async function listAdminUsers() {
  const { rows } = await pool.query<{
    id: string;
    email: string;
    full_name: string;
    role: AdminRole;
    status: AdminStatus;
    last_login_at: Date | null;
    created_at: Date;
    active_sessions: number;
  }>(`
    SELECT
      u.id,
      u.email,
      u.full_name,
      u.role,
      u.status,
      u.last_login_at,
      u.created_at,
      count(s.id) FILTER (WHERE s.revoked_at IS NULL AND s.expires_at > now())::int AS active_sessions
    FROM admin_users u
    LEFT JOIN admin_sessions s ON s.admin_id = u.id
    GROUP BY u.id
    ORDER BY u.created_at ASC
  `);

  return rows.map((row) => ({
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    status: row.status,
    activeSessions: row.active_sessions,
    lastLoginAt: row.last_login_at ? row.last_login_at.toISOString() : null,
    createdAt: row.created_at.toISOString()
  }));
}

export async function createAdminUser(
  actor: AuthenticatedAdmin,
  input: CreateAdminUserBody,
  ipAddress: string | null
) {
  const passwordHash = await hashPassword(input.password);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existing = await client.query('SELECT id FROM admin_users WHERE lower(email) = $1', [input.email]);
    if (existing.rows.length > 0) {
      throw ApiError.conflict('An administrator with that email address already exists.');
    }

    const { rows } = await client.query<{
      id: string;
      email: string;
      full_name: string;
      role: AdminRole;
      status: AdminStatus;
      created_at: Date;
    }>(
      `INSERT INTO admin_users (email, full_name, password_hash, role, status)
       VALUES ($1, $2, $3, $4, 'active')
       RETURNING id, email, full_name, role, status, created_at`,
      [input.email, input.fullName, passwordHash, input.role]
    );
    const created = rows[0];

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'admin.created',
        entityType: 'admin_user',
        entityId: created.id,
        metadata: { email: created.email, role: created.role, source: 'admin_api' },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
    return {
      id: created.id,
      email: created.email,
      fullName: created.full_name,
      role: created.role,
      status: created.status,
      activeSessions: 0,
      lastLoginAt: null,
      createdAt: created.created_at.toISOString()
    };
  } catch (err) {
    await client.query('ROLLBACK');
    if ((err as { code?: string }).code === '23505') {
      throw ApiError.conflict('An administrator with that email address already exists.');
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function updateAdminUser(
  actor: AuthenticatedAdmin,
  targetId: string,
  input: UpdateAdminUserBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{
      id: string;
      email: string;
      full_name: string;
      role: AdminRole;
      status: AdminStatus;
      last_login_at: Date | null;
      created_at: Date;
    }>(
      `SELECT id, email, full_name, role, status, last_login_at, created_at
       FROM admin_users
       WHERE id = $1
       FOR UPDATE`,
      [targetId]
    );

    const target = rows[0];
    if (!target) throw ApiError.notFound('Administrator not found.');

    const nextRole = input.role ?? target.role;
    const nextStatus = input.status ?? target.status;
    const nextName = input.fullName ?? target.full_name;

    if (target.id === actor.id && nextRole !== target.role) {
      throw ApiError.badRequest('You cannot change your own role.');
    }
    if (target.id === actor.id && nextStatus !== 'active') {
      throw ApiError.badRequest('You cannot deactivate your own account.');
    }

    const demotingOrDeactivatingSuper =
      target.role === 'super_admin' && target.status === 'active' && (nextRole !== 'super_admin' || nextStatus !== 'active');

    if (demotingOrDeactivatingSuper) {
      const superCount = await client.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM admin_users WHERE role = 'super_admin' AND status = 'active'`
      );
      if (superCount.rows[0].n <= 1) {
        throw ApiError.badRequest('At least one active super administrator is required.');
      }
    }

    const updated = await client.query<{
      id: string;
      email: string;
      full_name: string;
      role: AdminRole;
      status: AdminStatus;
      last_login_at: Date | null;
      created_at: Date;
    }>(
      `UPDATE admin_users
       SET full_name = $2, role = $3, status = $4
       WHERE id = $1
       RETURNING id, email, full_name, role, status, last_login_at, created_at`,
      [targetId, nextName, nextRole, nextStatus]
    );

    // Immediately revoke all active sessions if account is deactivated or suspended.
    if (nextStatus !== 'active') {
      await client.query(
        'UPDATE admin_sessions SET revoked_at = now() WHERE admin_id = $1 AND revoked_at IS NULL',
        [targetId]
      );
    }

    if (nextRole !== target.role) {
      await recordAuditLog(
        {
          actorAdminId: actor.id,
          actorLabel: actor.email,
          action: 'admin.role_changed',
          entityType: 'admin_user',
          entityId: targetId,
          metadata: { from: target.role, to: nextRole, targetEmail: target.email },
          ipAddress
        },
        client
      );
    }
    if (nextStatus !== target.status) {
      await recordAuditLog(
        {
          actorAdminId: actor.id,
          actorLabel: actor.email,
          action: 'admin.status_changed',
          entityType: 'admin_user',
          entityId: targetId,
          metadata: { from: target.status, to: nextStatus, targetEmail: target.email },
          ipAddress
        },
        client
      );
    }
    if (nextName !== target.full_name && nextRole === target.role && nextStatus === target.status) {
      await recordAuditLog(
        {
          actorAdminId: actor.id,
          actorLabel: actor.email,
          action: 'admin.profile_updated',
          entityType: 'admin_user',
          entityId: targetId,
          metadata: { targetEmail: target.email },
          ipAddress
        },
        client
      );
    }

    await client.query('COMMIT');
    const row = updated.rows[0];
    return {
      id: row.id,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      status: row.status,
      lastLoginAt: row.last_login_at ? row.last_login_at.toISOString() : null,
      createdAt: row.created_at.toISOString()
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export async function listAuditLogs(q: AuditLogQuery) {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  const like = (v: string) => `%${v.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
  if (q.actorId) where.push(`l.actor_admin_id = ${add(q.actorId)}`);
  if (q.action) where.push(`l.action = ${add(q.action)}`);
  if (q.entityType) where.push(`l.entity_type = ${add(q.entityType)}`);
  if (q.entityId) where.push(`l.entity_id = ${add(q.entityId)}`);
  if (q.from) where.push(`l.created_at >= ${add(q.from)}::date`);
  if (q.to) where.push(`l.created_at < (${add(q.to)}::date + 1)`);
  if (q.q) {
    const term = add(like(q.q));
    where.push(`(l.actor_label ILIKE ${term} OR l.action ILIKE ${term} OR l.entity_id ILIKE ${term} OR l.metadata::text ILIKE ${term})`);
  }
  const filterSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const filterParams = [...params];
  const limitParam = add(q.limit);
  const offsetParam = add(q.offset);

  const [rowsRes, countRes] = await Promise.all([
    pool.query<{
      id: string;
      actor_admin_id: string | null;
      actor_label: string;
      actor_name: string | null;
      actor_role: string | null;
      action: string;
      entity_type: string;
      entity_id: string | null;
      metadata: Record<string, unknown>;
      ip_address: string | null;
      created_at: Date;
    }>(
      `SELECT l.id::text, l.actor_admin_id, l.actor_label, u.full_name AS actor_name, u.role AS actor_role,
              l.action, l.entity_type, l.entity_id, l.metadata, l.ip_address, l.created_at
         FROM admin_audit_logs l
         LEFT JOIN admin_users u ON u.id = l.actor_admin_id
         ${filterSql}
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT ${limitParam} OFFSET ${offsetParam}`,
      params
    ),
    pool.query<{ total: number }>(`SELECT count(*)::int AS total FROM admin_audit_logs l ${filterSql}`, filterParams)
  ]);

  return {
    items: rowsRes.rows.map((r) => ({
      id: r.id,
      actorAdminId: r.actor_admin_id,
      actorLabel: r.actor_label,
      actorName: r.actor_name,
      actorRole: r.actor_role,
      action: r.action,
      entityType: r.entity_type,
      entityId: r.entity_id,
      metadata: redactAuditMetadata(r.metadata) as Record<string, unknown>,
      ipAddress: r.ip_address,
      createdAt: r.created_at.toISOString()
    })),
    meta: {
      total: countRes.rows[0].total,
      limit: q.limit,
      offset: q.offset
    }
  };
}

/** Distinct values for the audit filters, taken from the real log (no invented options). */
export async function listAuditFacets() {
  const [actions, entities, actors] = await Promise.all([
    pool.query<{ action: string; count: number }>('SELECT action, count(*)::int AS count FROM admin_audit_logs GROUP BY action ORDER BY action'),
    pool.query<{ entity_type: string; count: number }>('SELECT entity_type, count(*)::int AS count FROM admin_audit_logs GROUP BY entity_type ORDER BY entity_type'),
    pool.query<{ id: string; email: string; full_name: string; role: string }>(
      `SELECT u.id, u.email, u.full_name, u.role
         FROM admin_users u
        WHERE EXISTS (SELECT 1 FROM admin_audit_logs l WHERE l.actor_admin_id = u.id)
        ORDER BY u.full_name, u.email`
    )
  ]);
  return {
    actions: actions.rows.map((r) => ({ value: r.action, count: r.count })),
    entityTypes: entities.rows.map((r) => ({ value: r.entity_type, count: r.count })),
    actors: actors.rows.map((r) => ({ id: r.id, email: r.email, name: r.full_name, role: r.role }))
  };
}
