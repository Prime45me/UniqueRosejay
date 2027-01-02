import type { PoolClient } from 'pg';
import { env } from '../config/env.js';
import { pool } from '../db/client.js';
import { isIsoCurrency } from '../lib/currency.js';
import { hasApartmentTables } from '../apartments/tables.js';
import { hasHotelTables } from '../hotels/tables.js';
import { listOrderEmails, queueOrderEmails } from '../emails/outbox.js';
import { ApiError } from '../lib/http.js';
import { listOrderPayments } from '../payments/payments.js';
import { stockStatus, stockStatusSql } from '../store/catalogue.js';
import { restockOrder } from '../store/restock.js';
import { recordAuditLog } from './audit.js';
import {
  AWAITING_PAYMENT_SQL,
  PAID_TO_PROCESS_SQL,
  dateRangeSql,
  hasFulfilmentTracking,
  orderStageSql,
  type OrderStage
} from './orderStages.js';
import { deleteManagedImage, storeProductImage, validateImageUpload } from './media.js';
import type { AuthenticatedAdmin } from './auth.js';
import type {
  AddProductImageBody,
  AdjustStockBody,
  AdminOrderListQuery,
  AdminProductListQuery,
  CreateCategoryBody,
  CreateProductBody,
  CreateVariantBody,
  InventoryListQuery,
  OrderStatus,
  ReorderCategoriesBody,
  ReorderImagesBody,
  ReplaceImageQuery,
  RecordOrderHandoverBody,
  UpdateCategoryBody,
  UpdateImageBody,
  UploadImageQuery,
  StockAdjustmentQuery,
  UpdateOrderStatusBody,
  UpdateOrderFulfilmentBody,
  UpdateProductBody,
  UpdateVariantBody
} from './storeOpsSchemas.js';

/** A demonstration record never appears in the public Store, even when published (see PUBLIC_PRODUCT). */
const hiddenAsDemo = (isDemo: boolean) => isDemo && !env.STORE_SHOW_DEMO_PRODUCTS;

const escapeLike = (value: string) => value.replace(/[\\%_]/g, (char) => `\\${char}`);

/** Explicit lifecycle derived strictly from 0001_store.sql CHECK constraint. */
export const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  PENDING_REVIEW: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['FULFILLED', 'CANCELLED'],
  FULFILLED: [],
  CANCELLED: []
};

function mapPgError(err: unknown, context: string): never {
  const pgErr = err as { code?: string; constraint?: string };
  if (pgErr.code === '23505') {
    const c = String(pgErr.constraint ?? '');
    if (c.includes('product_categories') || c.includes('category_slug')) {
      throw ApiError.conflict('A category with that slug already exists.');
    }
    if (c.includes('sku')) throw ApiError.conflict('A variant with that SKU already exists.');
    if (c.includes('slug')) throw ApiError.conflict('A product with that slug already exists.');
    if (c.includes('option_values')) {
      throw ApiError.conflict('A variant with that option combination already exists for this product.');
    }
    throw ApiError.conflict(`Duplicate record conflict while ${context}.`);
  }
  if (pgErr.code === '23503') {
    if (String(pgErr.constraint ?? '').includes('currency')) {
      throw ApiError.badRequest('Use a current ISO 4217 currency code, for example GHS or USD.');
    }
    throw ApiError.badRequest(`Invalid reference while ${context}.`);
  }
  if (pgErr.code === '23514') {
    throw ApiError.badRequest(`Value violates database constraints while ${context}.`);
  }
  throw err;
}

type ProductOption = CreateProductBody['options'][number];

function variantMatchesOptions(
  values: Record<string, string>,
  options: ProductOption[],
  allowAdditionalKeys: boolean
) {
  const knownKeys = new Set(options.map((option) => option.key));
  const valuesMatch = options.every((option) => option.values.some((value) => value.value === values[option.key]));
  return valuesMatch && (allowAdditionalKeys || Object.keys(values).every((key) => knownKeys.has(key)));
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

export async function listAdminCategories() {
  const { rows } = await pool.query<{
    id: string;
    slug: string;
    name: string;
    parent_id: string | null;
    group_name: string | null;
    group_slug: string | null;
    presentation_mode: string;
    is_active: boolean;
    product_count: number;
  }>(`
    SELECT
      c.id,
      c.slug,
      c.name,
      c.parent_id,
      g.name AS group_name,
      g.slug AS group_slug,
      c.presentation_mode,
      c.is_active,
      (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND p.archived_at IS NULL) AS product_count
    FROM product_categories c
    LEFT JOIN product_categories g ON g.id = c.parent_id
    WHERE c.parent_id IS NOT NULL AND c.is_active AND g.is_active
    ORDER BY g.sort_order NULLS LAST, c.sort_order, c.name
  `);

  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    groupName: r.group_name,
    groupSlug: r.group_slug,
    presentationMode: r.presentation_mode,
    isActive: r.is_active,
    productCount: r.product_count
  }));
}

export async function listAdminCategoriesTree() {
  const { rows } = await pool.query<{
    id: string;
    parent_id: string | null;
    slug: string;
    name: string;
    description: string;
    presentation_mode: string;
    image_src: string | null;
    image_alt: string | null;
    sort_order: number;
    is_active: boolean;
    product_count: number;
    published_product_count: number;
    child_count: number;
    active_child_count: number;
    updated_at: Date;
  }>(`
    SELECT
      c.id,
      c.parent_id,
      c.slug,
      c.name,
      c.description,
      c.presentation_mode,
      c.image_src,
      c.image_alt,
      c.sort_order,
      c.is_active,
      (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND p.archived_at IS NULL) AS product_count,
      (SELECT count(*)::int FROM products p WHERE p.category_id = c.id AND p.is_published AND p.archived_at IS NULL) AS published_product_count,
      (SELECT count(*)::int FROM product_categories ch WHERE ch.parent_id = c.id) AS child_count,
      (SELECT count(*)::int FROM product_categories ch WHERE ch.parent_id = c.id AND ch.is_active) AS active_child_count,
      c.updated_at
    FROM product_categories c
    ORDER BY (c.parent_id IS NOT NULL), c.sort_order, c.name
  `);

  const mapped = rows.map((r) => ({
    id: r.id,
    parentId: r.parent_id,
    slug: r.slug,
    name: r.name,
    description: r.description,
    presentationMode: r.presentation_mode,
    imageSrc: r.image_src,
    imageAlt: r.image_alt,
    sortOrder: r.sort_order,
    isActive: r.is_active,
    productCount: r.product_count,
    publishedProductCount: r.published_product_count,
    childCount: r.child_count,
    activeChildCount: r.active_child_count,
    updatedAt: r.updated_at.toISOString()
  }));

  const groups = mapped.filter((c) => c.parentId === null);
  return groups.map((group) => ({
    ...group,
    children: mapped.filter((c) => c.parentId === group.id)
  }));
}

export async function createAdminCategory(
  actor: AuthenticatedAdmin,
  input: CreateCategoryBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const parentId = input.parentId ?? null;
    if (parentId !== null) {
      const parentRes = await client.query<{ id: string; parent_id: string | null; is_active: boolean }>(
        'SELECT id, parent_id, is_active FROM product_categories WHERE id = $1 FOR UPDATE',
        [parentId]
      );
      if (!parentRes.rows[0]) throw ApiError.badRequest('Selected parent group does not exist.');
      if (parentRes.rows[0].parent_id !== null) {
        throw ApiError.badRequest('Categories can only be nested under a top-level group.');
      }
      if (input.isActive && !parentRes.rows[0].is_active) {
        throw ApiError.badRequest('Activate the parent group before creating an active subcategory.');
      }
    }

    const dup = await client.query('SELECT id FROM product_categories WHERE slug = $1', [input.slug]);
    if (dup.rows.length > 0) throw ApiError.conflict('A category with that slug already exists.');

    const nextSort =
      input.sortOrder > 0
        ? input.sortOrder
        : (
            await client.query<{ next: number }>(
              parentId === null
                ? 'SELECT coalesce(max(sort_order) + 1, 0)::int AS next FROM product_categories WHERE parent_id IS NULL'
                : 'SELECT coalesce(max(sort_order) + 1, 0)::int AS next FROM product_categories WHERE parent_id = $1',
              parentId === null ? [] : [parentId]
            )
          ).rows[0].next;

    const { rows } = await client.query<{
      id: string;
      parent_id: string | null;
      slug: string;
      name: string;
      description: string;
      presentation_mode: string;
      image_src: string | null;
      image_alt: string | null;
      sort_order: number;
      is_active: boolean;
      updated_at: Date;
    }>(
      `INSERT INTO product_categories
         (parent_id, slug, name, description, presentation_mode, image_src, image_alt, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, parent_id, slug, name, description, presentation_mode, image_src, image_alt, sort_order, is_active, updated_at`,
      [
        parentId,
        input.slug,
        input.name,
        input.description,
        input.presentationMode,
        input.imageSrc ?? null,
        input.imageAlt ?? null,
        nextSort,
        input.isActive
      ]
    );
    const created = rows[0];

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'category.created',
        entityType: 'category',
        entityId: created.id,
        metadata: {
          after: {
            slug: created.slug,
            name: created.name,
            parentId: created.parent_id,
            presentationMode: created.presentation_mode,
            isActive: created.is_active
          }
        },
        ipAddress
      },
      client
    );

    await client.query('COMMIT');
    return {
      id: created.id,
      parentId: created.parent_id,
      slug: created.slug,
      name: created.name,
      description: created.description,
      presentationMode: created.presentation_mode,
      imageSrc: created.image_src,
      imageAlt: created.image_alt,
      sortOrder: created.sort_order,
      isActive: created.is_active,
      updatedAt: created.updated_at.toISOString()
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err, 'creating category');
  } finally {
    client.release();
  }
}

export async function updateAdminCategory(
  actor: AuthenticatedAdmin,
  id: string,
  input: UpdateCategoryBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existingRes = await client.query<{
      id: string;
      parent_id: string | null;
      slug: string;
      name: string;
      description: string;
      presentation_mode: string;
      image_src: string | null;
      image_alt: string | null;
      sort_order: number;
      is_active: boolean;
    }>('SELECT * FROM product_categories WHERE id = $1 FOR UPDATE', [id]);

    const prev = existingRes.rows[0];
    if (!prev) throw ApiError.notFound('Category not found.');

    const nextParentId = input.parentId === undefined ? prev.parent_id : input.parentId;
    const nextIsActive = input.isActive === undefined ? prev.is_active : input.isActive;

    // Prevent self-parenting / circular hierarchy.
    if (nextParentId === id) {
      throw ApiError.badRequest('A category cannot be its own parent.');
    }

    if (nextParentId !== prev.parent_id) {
      if (nextParentId !== null) {
        // Cannot move a group that already has child categories beneath another group (would create 3 levels / cycle).
        const childrenRes = await client.query<{ n: number }>(
          'SELECT count(*)::int AS n FROM product_categories WHERE parent_id = $1',
          [id]
        );
        if (childrenRes.rows[0].n > 0) {
          throw ApiError.conflict('Cannot move a group that has child categories. Move or deactivate its children first.');
        }

        const targetParentRes = await client.query<{ id: string; parent_id: string | null; is_active: boolean }>(
          'SELECT id, parent_id, is_active FROM product_categories WHERE id = $1 FOR UPDATE',
          [nextParentId]
        );
        if (!targetParentRes.rows[0]) throw ApiError.badRequest('Selected parent group does not exist.');
        if (targetParentRes.rows[0].parent_id !== null) {
          throw ApiError.badRequest('Categories can only be nested under a top-level group.');
        }
        if (nextIsActive && !targetParentRes.rows[0].is_active) {
          throw ApiError.badRequest('Activate the parent group before activating this subcategory.');
        }
      } else {
        // Converting a leaf category to a top-level group is forbidden while products reference it.
        const prodCountRes = await client.query<{ n: number }>(
          'SELECT count(*)::int AS n FROM products WHERE category_id = $1',
          [id]
        );
        if (prodCountRes.rows[0].n > 0) {
          throw ApiError.conflict('Cannot convert a category with existing products into a top-level group.');
        }
      }
    }

    if (nextIsActive && nextParentId !== null && input.parentId === undefined && input.isActive === true) {
      const parent = await client.query<{ is_active: boolean }>(
        'SELECT is_active FROM product_categories WHERE id = $1 FOR UPDATE',
        [nextParentId]
      );
      if (!parent.rows[0]?.is_active) {
        throw ApiError.badRequest('Activate the parent group before activating this subcategory.');
      }
    }

    // Protect existing public references when deactivating.
    if (prev.is_active && !nextIsActive) {
      if (nextParentId === null) {
        const activeChildren = await client.query<{ n: number }>(
          'SELECT count(*)::int AS n FROM product_categories WHERE parent_id = $1 AND is_active = true',
          [id]
        );
        if (activeChildren.rows[0].n > 0) {
          throw ApiError.conflict(
            `Deactivate or move the ${activeChildren.rows[0].n} active subcategor${activeChildren.rows[0].n === 1 ? 'y' : 'ies'} in this group first.`
          );
        }
      } else {
        const pubProds = await client.query<{ n: number }>(
          'SELECT count(*)::int AS n FROM products WHERE category_id = $1 AND is_published = true AND archived_at IS NULL',
          [id]
        );
        if (pubProds.rows[0].n > 0) {
          throw ApiError.conflict(
            `Cannot deactivate a category with ${pubProds.rows[0].n} published product${pubProds.rows[0].n === 1 ? '' : 's'}. Unpublish, archive, or reassign them first.`
          );
        }
      }
    }

    const nextSlug = input.slug ?? prev.slug;
    if (nextSlug !== prev.slug) {
      const dup = await client.query('SELECT id FROM product_categories WHERE slug = $1 AND id <> $2', [nextSlug, id]);
      if (dup.rows.length > 0) throw ApiError.conflict('A category with that slug already exists.');
    }

    const { rows } = await client.query<{
      id: string;
      parent_id: string | null;
      slug: string;
      name: string;
      description: string;
      presentation_mode: string;
      image_src: string | null;
      image_alt: string | null;
      sort_order: number;
      is_active: boolean;
      updated_at: Date;
    }>(
      `UPDATE product_categories SET
         parent_id = $2,
         slug = $3,
         name = $4,
         description = $5,
         presentation_mode = $6,
         image_src = $7,
         image_alt = $8,
         sort_order = $9,
         is_active = $10
       WHERE id = $1
       RETURNING id, parent_id, slug, name, description, presentation_mode, image_src, image_alt, sort_order, is_active, updated_at`,
      [
        id,
        nextParentId,
        nextSlug,
        input.name ?? prev.name,
        input.description ?? prev.description,
        input.presentationMode ?? prev.presentation_mode,
        input.imageSrc === undefined ? prev.image_src : input.imageSrc,
        input.imageAlt === undefined ? prev.image_alt : input.imageAlt,
        input.sortOrder ?? prev.sort_order,
        nextIsActive
      ]
    );
    const updated = rows[0];

    const action =
      input.isActive !== undefined && input.isActive !== prev.is_active
        ? input.isActive
          ? 'category.activated'
          : 'category.deactivated'
        : 'category.updated';

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action,
        entityType: 'category',
        entityId: id,
        metadata: {
          before: {
            slug: prev.slug,
            name: prev.name,
            parentId: prev.parent_id,
            presentationMode: prev.presentation_mode,
            isActive: prev.is_active
          },
          after: {
            slug: updated.slug,
            name: updated.name,
            parentId: updated.parent_id,
            presentationMode: updated.presentation_mode,
            isActive: updated.is_active
          }
        },
        ipAddress
      },
      client
    );

    await client.query('COMMIT');
    return {
      id: updated.id,
      parentId: updated.parent_id,
      slug: updated.slug,
      name: updated.name,
      description: updated.description,
      presentationMode: updated.presentation_mode,
      imageSrc: updated.image_src,
      imageAlt: updated.image_alt,
      sortOrder: updated.sort_order,
      isActive: updated.is_active,
      updatedAt: updated.updated_at.toISOString()
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err, 'updating category');
  } finally {
    client.release();
  }
}

export async function reorderAdminCategories(
  actor: AuthenticatedAdmin,
  input: ReorderCategoriesBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const siblingsRes = await client.query<{ id: string }>(
      input.parentId === null
        ? 'SELECT id FROM product_categories WHERE parent_id IS NULL FOR UPDATE'
        : 'SELECT id FROM product_categories WHERE parent_id = $1 FOR UPDATE',
      input.parentId === null ? [] : [input.parentId]
    );
    const existingIds = new Set(siblingsRes.rows.map((r) => r.id));
    if (
      existingIds.size !== input.categoryIds.length ||
      input.categoryIds.some((id) => !existingIds.has(id))
    ) {
      throw ApiError.conflict('The category list is out of date. Refresh and try reordering again.');
    }

    for (let i = 0; i < input.categoryIds.length; i += 1) {
      await client.query('UPDATE product_categories SET sort_order = $2 WHERE id = $1', [input.categoryIds[i], i]);
    }

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'category.reordered',
        entityType: 'category',
        entityId: input.parentId ?? 'root',
        metadata: { parentId: input.parentId, order: input.categoryIds },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
    return listAdminCategoriesTree();
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------

export async function listAdminProducts(q: AdminProductListQuery) {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (q.status === 'published') where.push('p.is_published = true AND p.archived_at IS NULL');
  else if (q.status === 'draft') where.push('p.is_published = false AND p.archived_at IS NULL');
  else if (q.status === 'archived') where.push('p.archived_at IS NOT NULL');

  if (q.category) {
    const p = add(q.category);
    where.push(`(c.slug = ${p} OR g.slug = ${p})`);
  }

  if (q.stockStatus !== 'all') {
    if (q.status !== 'archived') where.push('p.archived_at IS NULL');
    where.push(`(SELECT ${stockStatusSql('COALESCE(sum(av.stock_quantity), 0)')}
                   FROM product_variants av WHERE av.product_id = p.id AND av.is_active) = ${add(q.stockStatus)}`);
  }

  if (q.q) {
    const like = add(`%${escapeLike(q.q)}%`);
    where.push(`(
      p.name ILIKE ${like}
      OR p.slug ILIKE ${like}
      OR EXISTS (SELECT 1 FROM product_variants sv WHERE sv.product_id = p.id AND sv.sku ILIKE ${like})
    )`);
  }

  const filterSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limitParam = add(q.pageSize);
  const offsetParam = add((q.page - 1) * q.pageSize);

  const { rows } = await pool.query<{
    id: string;
    slug: string;
    name: string;
    short_description: string;
    category_id: string;
    category_slug: string;
    category_name: string;
    group_name: string | null;
    currency: string;
    base_price: string;
    is_published: boolean;
    is_featured: boolean;
    is_demo: boolean;
    archived_at: Date | null;
    sort_order: number;
    variant_count: number;
    active_variant_count: number;
    stock_units: number;
    active_stock_units: number;
    image_src: string | null;
    image_alt: string | null;
    updated_at: Date;
    total: number;
  }>(
    `SELECT
       p.id, p.slug, p.name, p.short_description,
       p.category_id, c.slug AS category_slug, c.name AS category_name, g.name AS group_name,
       p.currency, p.base_price::text, p.is_published, p.is_featured, p.is_demo, p.archived_at, p.sort_order,
       count(v.id)::int AS variant_count,
       count(v.id) FILTER (WHERE v.is_active)::int AS active_variant_count,
       COALESCE(sum(v.stock_quantity), 0)::int AS stock_units,
       COALESCE(sum(v.stock_quantity) FILTER (WHERE v.is_active), 0)::int AS active_stock_units,
       img.src AS image_src,
       img.alt AS image_alt,
       p.updated_at,
       count(*) OVER ()::int AS total
     FROM products p
     JOIN product_categories c ON c.id = p.category_id
     LEFT JOIN product_categories g ON g.id = c.parent_id
     LEFT JOIN product_variants v ON v.product_id = p.id
     LEFT JOIN LATERAL (
       SELECT src, alt FROM product_images i WHERE i.product_id = p.id ORDER BY i.sort_order LIMIT 1
     ) img ON true
     ${filterSql}
     GROUP BY p.id, c.slug, c.name, g.name, img.src, img.alt
     ORDER BY (p.archived_at IS NOT NULL) ASC, p.is_published DESC, p.sort_order ASC, p.name ASC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  );

  const total = rows[0]?.total ?? 0;
  return {
    items: rows.map((r) => ({
      id: r.id,
      slug: r.slug,
      name: r.name,
      shortDescription: r.short_description,
      categoryId: r.category_id,
      categorySlug: r.category_slug,
      categoryName: r.category_name,
      groupName: r.group_name,
      currency: r.currency.trim(),
      basePrice: r.base_price,
      isPublished: r.is_published,
      isFeatured: r.is_featured,
      isDemo: r.is_demo,
      hiddenAsDemo: hiddenAsDemo(r.is_demo),
      archivedAt: r.archived_at ? r.archived_at.toISOString() : null,
      sortOrder: r.sort_order,
      variantCount: r.variant_count,
      activeVariantCount: r.active_variant_count,
      stockUnits: r.stock_units,
      // What customers can buy: units held by inactive variants do not count.
      stockStatus: stockStatus(r.active_stock_units),
      image: r.image_src ? { src: r.image_src, alt: r.image_alt ?? r.name } : null,
      updatedAt: r.updated_at.toISOString()
    })),
    meta: {
      page: q.page,
      pageSize: q.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.pageSize))
    }
  };
}

export async function getAdminProduct(id: string) {
  const { rows } = await pool.query<{
    id: string;
    category_id: string;
    category_slug: string;
    category_name: string;
    group_name: string | null;
    slug: string;
    name: string;
    short_description: string;
    description: string;
    editorial_note: string | null;
    highlight_spec: string | null;
    care_notes: string | null;
    specifications: unknown;
    options: ProductOption[];
    currency: string;
    base_price: string;
    is_published: boolean;
    is_featured: boolean;
    is_demo: boolean;
    archived_at: Date | null;
    sort_order: number;
    created_at: Date;
    updated_at: Date;
  }>(
    `SELECT
       p.*,
       p.base_price::text,
       c.slug AS category_slug,
       c.name AS category_name,
       g.name AS group_name
     FROM products p
     JOIN product_categories c ON c.id = p.category_id
     LEFT JOIN product_categories g ON g.id = c.parent_id
     WHERE p.id = $1`,
    [id]
  );

  const p = rows[0];
  if (!p) throw ApiError.notFound('Product not found.');

  const [variantsRes, imagesRes] = await Promise.all([
    pool.query<{
      id: string;
      sku: string;
      option_values: Record<string, string>;
      price_override: string | null;
      stock_quantity: number;
      is_active: boolean;
      sort_order: number;
      created_at: Date;
      updated_at: Date;
    }>(
      `SELECT id, sku, option_values, price_override::text, stock_quantity, is_active, sort_order, created_at, updated_at
       FROM product_variants
       WHERE product_id = $1
       ORDER BY sort_order, sku`,
      [id]
    ),
    pool.query<{
      id: string;
      src: string;
      alt: string;
      width: number;
      height: number;
      focal_point: string | null;
      sort_order: number;
    }>(
      `SELECT id, src, alt, width, height, focal_point, sort_order
       FROM product_images
       WHERE product_id = $1
       ORDER BY sort_order, created_at`,
      [id]
    )
  ]);

  return {
    id: p.id,
    categoryId: p.category_id,
    categorySlug: p.category_slug,
    categoryName: p.category_name,
    groupName: p.group_name,
    slug: p.slug,
    name: p.name,
    shortDescription: p.short_description,
    description: p.description,
    editorialNote: p.editorial_note,
    highlightSpec: p.highlight_spec,
    careNotes: p.care_notes,
    specifications: p.specifications,
    options: p.options,
    currency: p.currency.trim(),
    currencyIsValid: isIsoCurrency(p.currency.trim()),
    basePrice: p.base_price,
    isPublished: p.is_published,
    isFeatured: p.is_featured,
    isDemo: p.is_demo,
    hiddenAsDemo: hiddenAsDemo(p.is_demo),
    archivedAt: p.archived_at ? p.archived_at.toISOString() : null,
    sortOrder: p.sort_order,
    createdAt: p.created_at.toISOString(),
    updatedAt: p.updated_at.toISOString(),
    images: imagesRes.rows.map((i) => ({
      id: i.id,
      src: i.src,
      alt: i.alt,
      width: i.width,
      height: i.height,
      focalPoint: i.focal_point,
      sortOrder: i.sort_order
    })),
    variants: variantsRes.rows.map((v) => ({
      id: v.id,
      sku: v.sku,
      optionValues: v.option_values,
      priceOverride: v.price_override,
      effectivePrice: v.price_override ?? p.base_price,
      stockQuantity: v.stock_quantity,
      stockStatus: stockStatus(v.stock_quantity),
      isActive: v.is_active,
      sortOrder: v.sort_order,
      createdAt: v.created_at.toISOString(),
      updatedAt: v.updated_at.toISOString()
    }))
  };
}

/** The public Store hides a product without an active variant, so it must not be shown as published. */
const NEEDS_ACTIVE_VARIANT = 'Add at least one active variant before publishing this product.';

export async function createAdminProduct(
  actor: AuthenticatedAdmin,
  input: CreateProductBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const cat = await client.query<{ id: string; parent_id: string | null }>(
      'SELECT id, parent_id FROM product_categories WHERE id = $1',
      [input.categoryId]
    );
    if (!cat.rows[0] || !cat.rows[0].parent_id) {
      throw ApiError.badRequest('Select a valid shoppable subcategory.');
    }
    if (input.initialVariant && !variantMatchesOptions(input.initialVariant.optionValues, input.options, true)) {
      throw ApiError.badRequest('Choose a value for every defined product option on the initial variant.');
    }
    if (input.isPublished && !input.initialVariant) throw ApiError.badRequest(NEEDS_ACTIVE_VARIANT);

    const inserted = await client.query<{ id: string }>(
      `INSERT INTO products (
         category_id, slug, name, short_description, description,
         editorial_note, highlight_spec, care_notes,
         specifications, options, currency, base_price,
         is_published, is_featured, is_demo, sort_order
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,$12,$13,$14,$15,$16)
       RETURNING id`,
      [
        input.categoryId,
        input.slug,
        input.name,
        input.shortDescription,
        input.description,
        input.editorialNote ?? null,
        input.highlightSpec ?? null,
        input.careNotes ?? null,
        JSON.stringify(input.specifications),
        JSON.stringify(input.options),
        input.currency,
        input.basePrice,
        input.isPublished,
        input.isFeatured,
        input.isDemo,
        input.sortOrder
      ]
    );
    const productId = inserted.rows[0].id;

    if (input.initialImage) {
      await client.query(
        `INSERT INTO product_images (product_id, src, alt, width, height, focal_point, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, 0)`,
        [
          productId,
          input.initialImage.src,
          input.initialImage.alt,
          input.initialImage.width,
          input.initialImage.height,
          input.initialImage.focalPoint ?? null
        ]
      );
    }

    if (input.initialVariant) {
      const vRes = await client.query<{ id: string }>(
        `INSERT INTO product_variants (product_id, sku, option_values, price_override, stock_quantity, is_active, sort_order)
         VALUES ($1, $2, $3::jsonb, $4, $5, true, 0)
         RETURNING id`,
        [
          productId,
          input.initialVariant.sku,
          JSON.stringify(input.initialVariant.optionValues),
          input.initialVariant.priceOverride ?? null,
          input.initialVariant.stockQuantity
        ]
      );
      if (input.initialVariant.stockQuantity > 0) {
        await client.query(
          `INSERT INTO stock_adjustments
             (variant_id, product_id, previous_quantity, new_quantity, delta, reason, note, actor_admin_id, actor_label)
           VALUES ($1, $2, 0, $3, $3, 'restock', 'Initial stock on product creation', $4, $5)`,
          [vRes.rows[0].id, productId, input.initialVariant.stockQuantity, actor.id, actor.email]
        );
      }
    }

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'product.created',
        entityType: 'product',
        entityId: productId,
        metadata: {
          after: {
            slug: input.slug,
            name: input.name,
            currency: input.currency,
            basePrice: input.basePrice,
            isPublished: input.isPublished,
            isDemo: input.isDemo
          }
        },
        ipAddress
      },
      client
    );

    await client.query('COMMIT');
    return getAdminProduct(productId);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err, 'creating product');
  } finally {
    client.release();
  }
}

export async function updateAdminProduct(
  actor: AuthenticatedAdmin,
  id: string,
  input: UpdateProductBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existingRes = await client.query<{
      id: string;
      category_id: string;
      slug: string;
      name: string;
      short_description: string;
      description: string;
      editorial_note: string | null;
      highlight_spec: string | null;
      care_notes: string | null;
      specifications: unknown;
      options: ProductOption[];
      currency: string;
      base_price: string;
      is_published: boolean;
      is_featured: boolean;
      is_demo: boolean;
      sort_order: number;
      archived_at: Date | null;
    }>('SELECT *, base_price::text FROM products WHERE id = $1 FOR UPDATE', [id]);

    const prev = existingRes.rows[0];
    if (!prev) throw ApiError.notFound('Product not found.');

    if (input.categoryId !== undefined) {
      const cat = await client.query<{ parent_id: string | null }>(
        'SELECT parent_id FROM product_categories WHERE id = $1',
        [input.categoryId]
      );
      if (!cat.rows[0] || !cat.rows[0].parent_id) {
        throw ApiError.badRequest('Select a valid shoppable subcategory.');
      }
    }

    if (input.options !== undefined) {
      const currentOptions = prev.options as ProductOption[];
      const nextOptions = input.options;
      const optionsChanged =
        JSON.stringify(currentOptions) !== JSON.stringify(nextOptions) ||
        (input.optionValueRenames?.length ?? 0) > 0;
      if (optionsChanged) {
        const variants = await client.query<{
          id: string;
          option_values: Record<string, string>;
          is_active: boolean;
        }>('SELECT id, option_values, is_active FROM product_variants WHERE product_id = $1 FOR UPDATE', [id]);
        const nextKeys = new Set(nextOptions.map((option) => option.key));
        const removedKeys = currentOptions.map((option) => option.key).filter((key) => !nextKeys.has(key));

        for (const rename of input.optionValueRenames ?? []) {
          const wasDefined = currentOptions.some(
            (option) => option.key === rename.key && option.values.some((value) => value.value === rename.from)
          );
          const willBeDefined = nextOptions.some(
            (option) => option.key === rename.key && option.values.some((value) => value.value === rename.to)
          );
          if (!wasDefined || !willBeDefined) {
            throw ApiError.badRequest('Option value changes must match an existing and a replacement option value.');
          }
        }

        for (const variant of variants.rows) {
          const nextValues = { ...variant.option_values };
          for (const rename of input.optionValueRenames ?? []) {
            if (nextValues[rename.key] === rename.from) nextValues[rename.key] = rename.to;
          }
          for (const key of removedKeys) delete nextValues[key];
          if (variant.is_active && !variantMatchesOptions(nextValues, nextOptions, false)) {
            throw ApiError.conflict(
              'Update active variants to use the new option values before saving these options.'
            );
          }
          if (JSON.stringify(nextValues) !== JSON.stringify(variant.option_values)) {
            await client.query('UPDATE product_variants SET option_values = $2::jsonb WHERE id = $1', [
              variant.id,
              JSON.stringify(nextValues)
            ]);
          }
        }
      }
    }

    const nextArchived = input.archived !== undefined ? input.archived : prev.archived_at !== null;
    // Archiving always forces unpublish so archived items can never remain publicly visible.
    const nextPublished = nextArchived ? false : input.isPublished ?? prev.is_published;
    const nextArchivedAt =
      input.archived === undefined ? prev.archived_at : input.archived ? prev.archived_at ?? new Date() : null;

    if (input.isPublished === true && nextArchived) {
      throw ApiError.badRequest('Restore the archived product before publishing it.');
    }
    // Older rows may hold a code saved before ISO 4217 validation. They stay editable, but cannot go on sale.
    const nextCurrency = input.currency ?? prev.currency.trim();
    if (nextPublished && !prev.is_published && !isIsoCurrency(nextCurrency)) {
      throw ApiError.badRequest(`Correct the product’s currency before publishing it: ${nextCurrency} is not a current ISO 4217 code.`);
    }
    if (nextPublished && !prev.is_published) {
      const active = await client.query('SELECT 1 FROM product_variants WHERE product_id = $1 AND is_active LIMIT 1', [id]);
      if (!active.rowCount) throw ApiError.badRequest(NEEDS_ACTIVE_VARIANT);
    }

    await client.query(
      `UPDATE products SET
         category_id = $2,
         slug = $3,
         name = $4,
         short_description = $5,
         description = $6,
         editorial_note = $7,
         highlight_spec = $8,
         care_notes = $9,
         specifications = $10::jsonb,
         options = $11::jsonb,
         currency = $12,
         base_price = $13,
         is_published = $14,
         is_featured = $15,
         is_demo = $16,
         sort_order = $17,
         archived_at = $18
       WHERE id = $1`,
      [
        id,
        input.categoryId ?? prev.category_id,
        input.slug ?? prev.slug,
        input.name ?? prev.name,
        input.shortDescription ?? prev.short_description,
        input.description ?? prev.description,
        input.editorialNote === undefined ? prev.editorial_note : input.editorialNote,
        input.highlightSpec === undefined ? prev.highlight_spec : input.highlightSpec,
        input.careNotes === undefined ? prev.care_notes : input.careNotes,
        JSON.stringify(input.specifications ?? prev.specifications),
        JSON.stringify(input.options ?? prev.options),
        nextCurrency,
        input.basePrice ?? prev.base_price,
        nextPublished,
        input.isFeatured ?? prev.is_featured,
        input.isDemo ?? prev.is_demo,
        input.sortOrder ?? prev.sort_order,
        nextArchivedAt
      ]
    );

    const before = {
      name: prev.name,
      slug: prev.slug,
      basePrice: prev.base_price,
      currency: prev.currency.trim(),
      isPublished: prev.is_published,
      isFeatured: prev.is_featured,
      archived: prev.archived_at !== null
    };
    const after = {
      name: input.name ?? prev.name,
      slug: input.slug ?? prev.slug,
      basePrice: input.basePrice ?? prev.base_price,
      currency: nextCurrency,
      isPublished: nextPublished,
      isFeatured: input.isFeatured ?? prev.is_featured,
      archived: nextArchived
    };

    const action =
      input.archived === true && prev.archived_at === null
        ? 'product.archived'
        : input.archived === false && prev.archived_at !== null
          ? 'product.unarchived'
          : input.isPublished !== undefined && input.isPublished !== prev.is_published
            ? input.isPublished
              ? 'product.published'
              : 'product.unpublished'
            : 'product.updated';

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action,
        entityType: 'product',
        entityId: id,
        metadata: { before, after },
        ipAddress
      },
      client
    );

    await client.query('COMMIT');
    return getAdminProduct(id);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err, 'updating product');
  } finally {
    client.release();
  }
}

/** True for an order `o` paid for only in Paystack's test mode. An order with no payment attempt may be a real request. */
const TEST_ORDER = '(SELECT coalesce(bool_and(p.is_test), false) FROM payments p WHERE p.order_id = o.id)';

/**
 * Permanently deletes a cancelled order that was only ever paid for in Paystack's test mode. Every other order
 * is refused, because it is a business record. Cancelling first settles the stock; its history entries stay.
 */
export async function deleteTestOrder(actor: AuthenticatedAdmin, reference: string, ipAddress: string | null) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string; status: OrderStatus; currency: string; items_subtotal: string; is_test: boolean }>(
      `SELECT o.id, o.status, o.currency, o.items_subtotal::text, ${TEST_ORDER} AS is_test FROM orders o WHERE o.reference = $1 FOR UPDATE OF o`,
      [reference]
    );
    const order = rows[0];
    if (!order) throw ApiError.notFound('Order not found.');
    if (!order.is_test) throw ApiError.conflict('Only orders paid in Paystack test mode can be deleted. Real orders are kept as business records.');
    if (order.status !== 'CANCELLED') throw ApiError.conflict('Cancel this test order first, so its stock is settled. Then delete it.');

    await client.query('UPDATE stock_adjustments SET order_id = NULL WHERE order_id = $1', [order.id]);
    await client.query('DELETE FROM notification_outbox WHERE event_reference = $1', [reference]);
    await client.query('DELETE FROM payments WHERE order_id = $1', [order.id]);
    await client.query('DELETE FROM order_fulfilment_history WHERE order_id = $1', [order.id]);
    await client.query('DELETE FROM order_status_history WHERE order_id = $1', [order.id]);
    const items = await client.query<{ sku: string; quantity: number }>('DELETE FROM order_items WHERE order_id = $1 RETURNING sku, quantity', [order.id]);
    await client.query('DELETE FROM orders WHERE id = $1', [order.id]);
    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'order.test_deleted',
        entityType: 'order',
        entityId: order.id,
        metadata: { reference, itemsSubtotal: order.items_subtotal, currency: order.currency.trim(), items: items.rows },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
    return { deleted: true, reference };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err, 'deleting test order');
  } finally {
    client.release();
  }
}

/**
 * Permanently deletes a product that has never been ordered, with its variants, images and stock history.
 * A product on any order is refused: past orders keep pointing at it, so it can only be archived.
 * The audit entry keeps what the product was, because its own records are gone afterwards.
 */
export async function deleteAdminProduct(actor: AuthenticatedAdmin, id: string, ipAddress: string | null) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{
      name: string;
      slug: string;
      currency: string;
      base_price: string;
      is_published: boolean;
      archived_at: Date | null;
    }>(
      // NO KEY, so an order already being placed can finish; its lines are then seen by the check below.
      'SELECT name, slug, currency, base_price::text, is_published, archived_at FROM products WHERE id = $1 FOR NO KEY UPDATE',
      [id]
    );
    const product = rows[0];
    if (!product) throw ApiError.notFound('Product not found.');

    // Checkout locks variants in this order too. Holding them stops a new order from starting.
    const variants = await client.query<{ sku: string; stock_quantity: number }>(
      'SELECT sku, stock_quantity FROM product_variants WHERE product_id = $1 ORDER BY id FOR UPDATE',
      [id]
    );
    const ordered = await client.query<{ reference: string; is_test: boolean }>(
      `SELECT o.reference, ${TEST_ORDER} AS is_test FROM orders o WHERE o.id IN (SELECT order_id FROM order_items WHERE product_id = $1) ORDER BY o.created_at`,
      [id]
    );
    if (ordered.rows.length) {
      const references = ordered.rows.map((order) => order.reference);
      if (ordered.rows.every((order) => order.is_test)) {
        throw ApiError.conflict(
          `This product is only in test orders (${references.slice(0, 5).join(', ')}${references.length > 5 ? ' and others' : ''}). Open each one under Orders, cancel it if needed and choose "Delete test order". Then delete the product.`
        );
      }
      throw ApiError.conflict(
        product.archived_at
          ? 'This product is part of past orders, so it cannot be deleted. It is archived and hidden from the Store.'
          : 'This product is part of past orders, so it cannot be deleted. Archive it to hide it from the Store.'
      );
    }

    const history = await client.query('DELETE FROM stock_adjustments WHERE product_id = $1', [id]);
    const images = await client.query<{ src: string }>('DELETE FROM product_images WHERE product_id = $1 RETURNING src', [id]);
    await client.query('DELETE FROM products WHERE id = $1', [id]);

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'product.deleted',
        entityType: 'product',
        entityId: id,
        metadata: {
          name: product.name,
          slug: product.slug,
          basePrice: product.base_price,
          currency: product.currency.trim(),
          isPublished: product.is_published,
          archived: product.archived_at !== null,
          variants: variants.rows.map((variant) => ({ sku: variant.sku, stockQuantity: variant.stock_quantity })),
          stockHistoryEntries: history.rowCount ?? 0,
          images: images.rowCount ?? 0
        },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');

    // As with removing one image: files go only after the commit, and only when nothing else uses them.
    // A file that cannot be removed is left for the orphan cleanup; the product itself is already deleted.
    for (const src of new Set(images.rows.map((image) => image.src))) {
      await deleteManagedImageIfUnreferenced(src).catch(() => false);
    }
    return { deleted: true, id };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err, 'deleting product');
  } finally {
    client.release();
  }
}

export async function addAdminProductImage(
  actor: AuthenticatedAdmin,
  productId: string,
  input: AddProductImageBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const prod = await client.query('SELECT id, name FROM products WHERE id = $1', [productId]);
    if (!prod.rows[0]) throw ApiError.notFound('Product not found.');

    const { rows } = await client.query<{
      id: string;
      src: string;
      alt: string;
      width: number;
      height: number;
      focal_point: string | null;
      sort_order: number;
    }>(
      `INSERT INTO product_images (product_id, src, alt, width, height, focal_point, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, src, alt, width, height, focal_point, sort_order`,
      [productId, input.src, input.alt, input.width, input.height, input.focalPoint ?? null, input.sortOrder]
    );
    const img = rows[0];

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'product.image_added',
        entityType: 'product_image',
        entityId: img.id,
        metadata: { productId, src: img.src, alt: img.alt },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
    return {
      id: img.id,
      src: img.src,
      alt: img.alt,
      width: img.width,
      height: img.height,
      focalPoint: img.focal_point,
      sortOrder: img.sort_order
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err, 'adding product image');
  } finally {
    client.release();
  }
}

/** Deletes a managed file only when no product, hotel or apartment photograph still uses it. */
export async function deleteManagedImageIfUnreferenced(src: string): Promise<boolean> {
  const hotels = (await hasHotelTables()) ? 'UNION ALL SELECT 1 FROM hotel_images WHERE src = $1' : '';
  const apartments = (await hasApartmentTables()) ? 'UNION ALL SELECT 1 FROM apartment_images WHERE src = $1' : '';
  const { rowCount } = await pool.query(`SELECT 1 FROM product_images WHERE src = $1 ${hotels} ${apartments} LIMIT 1`, [src]);
  if (rowCount) return false;
  return deleteManagedImage(src);
}

export async function removeAdminProductImage(
  actor: AuthenticatedAdmin,
  productId: string,
  imageId: string,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const deleted = await client.query<{ id: string; src: string }>(
      'DELETE FROM product_images WHERE id = $1 AND product_id = $2 RETURNING id, src',
      [imageId, productId]
    );
    if (!deleted.rows[0]) throw ApiError.notFound('Image not found for this product.');

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'product.image_removed',
        entityType: 'product_image',
        entityId: imageId,
        metadata: { productId, src: deleted.rows[0].src },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
    // The row is gone; remove the stored file only after the commit succeeded and only if no other
    // product_images row still references it. A failure here leaves an unreferenced file for orphan cleanup.
    const fileRemoved = await deleteManagedImageIfUnreferenced(deleted.rows[0].src);
    return { deleted: true, id: imageId, fileRemoved };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

type ImageRow = {
  id: string;
  src: string;
  alt: string;
  width: number;
  height: number;
  focal_point: string | null;
  sort_order: number;
};

const mapImage = (img: ImageRow) => ({
  id: img.id,
  src: img.src,
  alt: img.alt,
  width: img.width,
  height: img.height,
  focalPoint: img.focal_point,
  sortOrder: img.sort_order
});

async function lockProduct(client: PoolClient, productId: string) {
  const prod = await client.query<{ id: string; name: string }>('SELECT id, name FROM products WHERE id = $1 FOR UPDATE', [productId]);
  if (!prod.rows[0]) throw ApiError.notFound('Product not found.');
  return prod.rows[0];
}

/**
 * Uploads a new product image. Order of operations protects existing records:
 *   1. validate the bytes (format by signature, size, dimensions) — nothing written yet;
 *   2. store the file atomically — a storage failure returns 503 and touches no database row;
 *   3. insert the row + audit entry in one transaction — if it fails, the new file is deleted.
 */
export async function uploadAdminProductImage(
  actor: AuthenticatedAdmin,
  productId: string,
  body: unknown,
  contentType: string | undefined,
  input: UploadImageQuery,
  ipAddress: string | null
) {
  const image = validateImageUpload(body, contentType);
  // Fail fast on unknown products before writing anything to disk.
  const exists = await pool.query('SELECT 1 FROM products WHERE id = $1', [productId]);
  if (!exists.rows[0]) throw ApiError.notFound('Product not found.');

  const stored = await storeProductImage(body as Buffer, image);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockProduct(client, productId);
    const nextOrder =
      input.sortOrder ??
      (await client.query<{ next: number }>('SELECT coalesce(max(sort_order) + 1, 0)::int AS next FROM product_images WHERE product_id = $1', [productId]))
        .rows[0].next;
    const { rows } = await client.query<ImageRow>(
      `INSERT INTO product_images (product_id, src, alt, width, height, focal_point, sort_order)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id, src, alt, width, height, focal_point, sort_order`,
      [productId, stored.src, input.alt, image.width, image.height, input.focalPoint ?? null, Math.min(nextOrder, 999)]
    );
    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'product.image_uploaded',
        entityType: 'product_image',
        entityId: rows[0].id,
        metadata: { productId, src: stored.src, alt: input.alt, format: image.format, bytes: image.bytes, width: image.width, height: image.height },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
    return mapImage(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    await deleteManagedImage(stored.src);
    mapPgError(err, 'saving the uploaded image');
  } finally {
    client.release();
  }
}

/**
 * Replaces the file behind an existing image, keeping its id, alt text and position. The old file is
 * deleted only after the new row state is committed; on any failure the new file is removed and the
 * record still points at the original, intact file.
 */
export async function replaceAdminProductImageFile(
  actor: AuthenticatedAdmin,
  productId: string,
  imageId: string,
  body: unknown,
  contentType: string | undefined,
  input: ReplaceImageQuery,
  ipAddress: string | null
) {
  const image = validateImageUpload(body, contentType);
  const exists = await pool.query('SELECT 1 FROM product_images WHERE id = $1 AND product_id = $2', [imageId, productId]);
  if (!exists.rows[0]) throw ApiError.notFound('Image not found for this product.');

  const stored = await storeProductImage(body as Buffer, image);
  const client = await pool.connect();
  let previousSrc: string | null = null;
  try {
    await client.query('BEGIN');
    await lockProduct(client, productId);
    const current = await client.query<ImageRow>(
      'SELECT id, src, alt, width, height, focal_point, sort_order FROM product_images WHERE id = $1 AND product_id = $2 FOR UPDATE',
      [imageId, productId]
    );
    if (!current.rows[0]) throw ApiError.notFound('Image not found for this product.');
    previousSrc = current.rows[0].src;
    const { rows } = await client.query<ImageRow>(
      `UPDATE product_images SET src = $3, width = $4, height = $5, alt = coalesce($6, alt)
        WHERE id = $1 AND product_id = $2
        RETURNING id, src, alt, width, height, focal_point, sort_order`,
      [imageId, productId, stored.src, image.width, image.height, input.alt ?? null]
    );
    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'product.image_replaced',
        entityType: 'product_image',
        entityId: imageId,
        metadata: {
          productId,
          before: { src: previousSrc, width: current.rows[0].width, height: current.rows[0].height },
          after: { src: stored.src, width: image.width, height: image.height },
          format: image.format,
          bytes: image.bytes
        },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    await deleteManagedImage(stored.src);
    mapPgError(err, 'replacing the image');
  } finally {
    client.release();
  }
  const previousFileRemoved = previousSrc && previousSrc !== stored.src ? await deleteManagedImageIfUnreferenced(previousSrc) : false;
  const fresh = await pool.query<ImageRow>('SELECT id, src, alt, width, height, focal_point, sort_order FROM product_images WHERE id = $1', [imageId]);
  return { image: mapImage(fresh.rows[0]), previousFileRemoved };
}

export async function updateAdminProductImage(
  actor: AuthenticatedAdmin,
  productId: string,
  imageId: string,
  input: UpdateImageBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<ImageRow>(
      'SELECT id, src, alt, width, height, focal_point, sort_order FROM product_images WHERE id = $1 AND product_id = $2 FOR UPDATE',
      [imageId, productId]
    );
    const before = current.rows[0];
    if (!before) throw ApiError.notFound('Image not found for this product.');
    const nextAlt = input.alt ?? before.alt;
    const nextFocal = input.focalPoint === undefined ? before.focal_point : input.focalPoint;
    const { rows } = await client.query<ImageRow>(
      `UPDATE product_images SET alt = $3, focal_point = $4 WHERE id = $1 AND product_id = $2
        RETURNING id, src, alt, width, height, focal_point, sort_order`,
      [imageId, productId, nextAlt, nextFocal]
    );
    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'product.image_updated',
        entityType: 'product_image',
        entityId: imageId,
        metadata: { productId, before: { alt: before.alt, focalPoint: before.focal_point }, after: { alt: nextAlt, focalPoint: nextFocal } },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
    return mapImage(rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err, 'updating the image');
  } finally {
    client.release();
  }
}

/** Sets the display order. The id list must be exactly the product's current images. */
export async function reorderAdminProductImages(
  actor: AuthenticatedAdmin,
  productId: string,
  input: ReorderImagesBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockProduct(client, productId);
    const current = await client.query<{ id: string }>('SELECT id FROM product_images WHERE product_id = $1 ORDER BY sort_order, id', [productId]);
    const currentIds = current.rows.map((r) => r.id);
    const same = currentIds.length === input.imageIds.length && input.imageIds.every((id) => currentIds.includes(id));
    if (!same) {
      throw ApiError.conflict('The image list has changed. Reload the product and try again.');
    }
    for (const [index, id] of input.imageIds.entries()) {
      await client.query('UPDATE product_images SET sort_order = $3 WHERE id = $1 AND product_id = $2', [id, productId, index]);
    }
    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'product.images_reordered',
        entityType: 'product',
        entityId: productId,
        metadata: { before: { order: currentIds }, after: { order: input.imageIds } },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
    const { rows } = await pool.query<ImageRow>(
      'SELECT id, src, alt, width, height, focal_point, sort_order FROM product_images WHERE product_id = $1 ORDER BY sort_order, id',
      [productId]
    );
    return rows.map(mapImage);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}


// ---------------------------------------------------------------------------
// Variants
// ---------------------------------------------------------------------------

export async function createAdminVariant(
  actor: AuthenticatedAdmin,
  productId: string,
  input: CreateVariantBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const prod = await client.query<{ id: string; name: string; base_price: string; options: ProductOption[] }>(
      'SELECT id, name, base_price::text, options FROM products WHERE id = $1 FOR UPDATE',
      [productId]
    );
    if (!prod.rows[0]) throw ApiError.notFound('Product not found.');
    if (input.isActive && !variantMatchesOptions(input.optionValues, prod.rows[0].options, true)) {
      throw ApiError.badRequest('Choose a value for every defined product option before activating this variant.');
    }

    const { rows } = await client.query<{
      id: string;
      sku: string;
      option_values: Record<string, string>;
      price_override: string | null;
      stock_quantity: number;
      is_active: boolean;
      sort_order: number;
      created_at: Date;
      updated_at: Date;
    }>(
      `INSERT INTO product_variants (product_id, sku, option_values, price_override, stock_quantity, is_active, sort_order)
       VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)
       RETURNING id, sku, option_values, price_override::text, stock_quantity, is_active, sort_order, created_at, updated_at`,
      [
        productId,
        input.sku,
        JSON.stringify(input.optionValues),
        input.priceOverride ?? null,
        input.stockQuantity,
        input.isActive,
        input.sortOrder
      ]
    );
    const v = rows[0];

    if (v.stock_quantity > 0) {
      await client.query(
        `INSERT INTO stock_adjustments
           (variant_id, product_id, previous_quantity, new_quantity, delta, reason, note, actor_admin_id, actor_label)
         VALUES ($1, $2, 0, $3, $3, 'restock', 'Initial stock on variant creation', $4, $5)`,
        [v.id, productId, v.stock_quantity, actor.id, actor.email]
      );
    }

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'variant.created',
        entityType: 'product_variant',
        entityId: v.id,
        metadata: {
          productId,
          after: {
            sku: v.sku,
            optionValues: v.option_values,
            priceOverride: v.price_override,
            stockQuantity: v.stock_quantity,
            isActive: v.is_active
          }
        },
        ipAddress
      },
      client
    );

    await client.query('COMMIT');
    return {
      id: v.id,
      sku: v.sku,
      optionValues: v.option_values,
      priceOverride: v.price_override,
      effectivePrice: v.price_override ?? prod.rows[0].base_price,
      stockQuantity: v.stock_quantity,
      stockStatus: stockStatus(v.stock_quantity),
      isActive: v.is_active,
      sortOrder: v.sort_order,
      createdAt: v.created_at.toISOString(),
      updatedAt: v.updated_at.toISOString()
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err, 'creating variant');
  } finally {
    client.release();
  }
}

export async function updateAdminVariant(
  actor: AuthenticatedAdmin,
  productId: string,
  variantId: string,
  input: UpdateVariantBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Product first, as in updateAdminProduct: publishing and switching variants off then take turns.
    const parent = await client.query<{ is_published: boolean }>('SELECT is_published FROM products WHERE id = $1 FOR NO KEY UPDATE', [productId]);
    const existing = await client.query<{
      id: string;
      product_id: string;
      sku: string;
      option_values: Record<string, string>;
      price_override: string | null;
      stock_quantity: number;
      is_active: boolean;
      sort_order: number;
      base_price: string;
      options: ProductOption[];
    }>(
      `SELECT v.id, v.product_id, v.sku, v.option_values, v.price_override::text, v.stock_quantity, v.is_active, v.sort_order, p.base_price::text, p.options
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       WHERE v.id = $1 AND v.product_id = $2
       FOR UPDATE OF v`,
      [variantId, productId]
    );
    const prev = existing.rows[0];
    if (!prev) throw ApiError.notFound('Variant not found for this product.');

    const nextSku = input.sku ?? prev.sku;
    const nextOptions = input.optionValues ?? prev.option_values;
    const nextPrice = input.priceOverride === undefined ? prev.price_override : input.priceOverride;
    const nextActive = input.isActive ?? prev.is_active;
    const nextSort = input.sortOrder ?? prev.sort_order;
    if (nextActive && !variantMatchesOptions(nextOptions, prev.options, true)) {
      throw ApiError.badRequest('Choose a value for every defined product option before activating this variant.');
    }
    if (prev.is_active && !nextActive && parent.rows[0]?.is_published) {
      const others = await client.query('SELECT 1 FROM product_variants WHERE product_id = $1 AND id <> $2 AND is_active LIMIT 1', [productId, variantId]);
      if (!others.rowCount) {
        throw ApiError.conflict('This is the only active variant of a published product. Unpublish the product or activate another variant first.');
      }
    }

    const { rows } = await client.query<{
      id: string;
      sku: string;
      option_values: Record<string, string>;
      price_override: string | null;
      stock_quantity: number;
      is_active: boolean;
      sort_order: number;
      created_at: Date;
      updated_at: Date;
    }>(
      `UPDATE product_variants
       SET sku = $2, option_values = $3::jsonb, price_override = $4, is_active = $5, sort_order = $6
       WHERE id = $1
       RETURNING id, sku, option_values, price_override::text, stock_quantity, is_active, sort_order, created_at, updated_at`,
      [variantId, nextSku, JSON.stringify(nextOptions), nextPrice, nextActive, nextSort]
    );
    const v = rows[0];

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'variant.updated',
        entityType: 'product_variant',
        entityId: v.id,
        metadata: {
          productId,
          before: {
            sku: prev.sku,
            optionValues: prev.option_values,
            priceOverride: prev.price_override,
            isActive: prev.is_active
          },
          after: {
            sku: v.sku,
            optionValues: v.option_values,
            priceOverride: v.price_override,
            isActive: v.is_active
          }
        },
        ipAddress
      },
      client
    );
    await client.query('COMMIT');
    return {
      id: v.id,
      sku: v.sku,
      optionValues: v.option_values,
      priceOverride: v.price_override,
      effectivePrice: v.price_override ?? prev.base_price,
      stockQuantity: v.stock_quantity,
      stockStatus: stockStatus(v.stock_quantity),
      isActive: v.is_active,
      sortOrder: v.sort_order,
      createdAt: v.created_at.toISOString(),
      updatedAt: v.updated_at.toISOString()
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    mapPgError(err, 'updating variant');
  } finally {
    client.release();
  }
}

// ---------------------------------------------------------------------------
// Inventory & Stock Adjustments
// ---------------------------------------------------------------------------

export async function listAdminInventory(q: InventoryListQuery) {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  if (q.includeArchived !== 'true') where.push('p.archived_at IS NULL');
  if (q.category) {
    const p = add(q.category);
    where.push(`(c.slug = ${p} OR g.slug = ${p})`);
  }
  if (q.variantStatus !== 'all') where.push(q.variantStatus === 'active' ? 'v.is_active' : 'NOT v.is_active');
  if (q.stockStatus !== 'all') where.push(`${stockStatusSql('v.stock_quantity')} = ${add(q.stockStatus)}`);

  if (q.q) {
    const like = add(`%${escapeLike(q.q)}%`);
    where.push(`(v.sku ILIKE ${like} OR p.name ILIKE ${like} OR p.slug ILIKE ${like})`);
  }

  const filterSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limitParam = add(q.pageSize);
  const offsetParam = add((q.page - 1) * q.pageSize);

  const { rows } = await pool.query<{
    variant_id: string;
    product_id: string;
    product_name: string;
    product_slug: string;
    is_published: boolean;
    archived_at: Date | null;
    category_name: string;
    sku: string;
    option_values: Record<string, string>;
    currency: string;
    effective_price: string;
    stock_quantity: number;
    is_active: boolean;
    updated_at: Date;
    total: number;
  }>(
    `SELECT
       v.id AS variant_id,
       p.id AS product_id,
       p.name AS product_name,
       p.slug AS product_slug,
       p.is_published,
       p.archived_at,
       c.name AS category_name,
       v.sku,
       v.option_values,
       p.currency,
       coalesce(v.price_override, p.base_price)::text AS effective_price,
       v.stock_quantity,
       v.is_active,
       v.updated_at,
       count(*) OVER ()::int AS total
     FROM product_variants v
     JOIN products p ON p.id = v.product_id
     JOIN product_categories c ON c.id = p.category_id
     LEFT JOIN product_categories g ON g.id = c.parent_id
     ${filterSql}
     ORDER BY v.stock_quantity ASC, p.name ASC, v.sku ASC
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  );

  const total = rows[0]?.total ?? 0;
  return {
    items: rows.map((r) => ({
      variantId: r.variant_id,
      productId: r.product_id,
      productName: r.product_name,
      productSlug: r.product_slug,
      isPublished: r.is_published,
      archivedAt: r.archived_at ? r.archived_at.toISOString() : null,
      categoryName: r.category_name,
      sku: r.sku,
      optionValues: r.option_values,
      currency: r.currency.trim(),
      effectivePrice: r.effective_price,
      stockQuantity: r.stock_quantity,
      stockStatus: stockStatus(r.stock_quantity),
      isActive: r.is_active,
      updatedAt: r.updated_at.toISOString()
    })),
    meta: {
      page: q.page,
      pageSize: q.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.pageSize))
    }
  };
}

export async function adjustAdminStock(
  actor: AuthenticatedAdmin,
  input: AdjustStockBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Lock the variant row so concurrent adjustments serialize cleanly with zero lost updates.
    const { rows } = await client.query<{
      id: string;
      product_id: string;
      sku: string;
      stock_quantity: number;
      product_name: string;
    }>(
      `SELECT v.id, v.product_id, v.sku, v.stock_quantity, p.name AS product_name
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       WHERE v.id = $1
       FOR UPDATE OF v`,
      [input.variantId]
    );

    const variant = rows[0];
    if (!variant) throw ApiError.notFound('Variant not found.');

    // Idempotent replay: checked after the row lock, so a concurrent duplicate waits for the first
    // request to commit and then sees its row. The unique index on request_id is the final guard.
    if (input.requestId) {
      const prior = await findAdjustmentByRequestId(client, input.requestId);
      if (prior) {
        await client.query('ROLLBACK');
        return replayAdjustment(prior, input.variantId);
      }
    }

    const previousQty = variant.stock_quantity;
    const newQty = input.mode === 'set' ? input.value : previousQty + input.value;
    if (newQty < 0) {
      throw ApiError.conflict(`Adjustment rejected: stock cannot drop below zero (current: ${previousQty}).`);
    }
    if (newQty > 1000000) {
      throw ApiError.badRequest('Stock quantity cannot exceed 1,000,000 units.');
    }
    const delta = newQty - previousQty;

    await client.query('UPDATE product_variants SET stock_quantity = $2 WHERE id = $1', [variant.id, newQty]);

    const adjRes = await client.query<{ id: string; created_at: Date }>(
      `INSERT INTO stock_adjustments
         (variant_id, product_id, previous_quantity, new_quantity, delta, reason, note, actor_admin_id, actor_label, request_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING id::text, created_at`,
      [
        variant.id,
        variant.product_id,
        previousQty,
        newQty,
        delta,
        input.reason,
        input.note ?? null,
        actor.id,
        actor.email,
        input.requestId ?? null
      ]
    );

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'inventory.adjusted',
        entityType: 'product_variant',
        entityId: variant.id,
        metadata: {
          productId: variant.product_id,
          sku: variant.sku,
          reason: input.reason,
          before: { stockQuantity: previousQty },
          after: { stockQuantity: newQty },
          delta,
          note: input.note ?? null,
          requestId: input.requestId ?? null
        },
        ipAddress
      },
      client
    );

    await client.query('COMMIT');
    return {
      adjustmentId: adjRes.rows[0].id,
      variantId: variant.id,
      productId: variant.product_id,
      sku: variant.sku,
      previousQuantity: previousQty,
      newQuantity: newQty,
      delta,
      stockStatus: stockStatus(newQty),
      reason: input.reason,
      note: input.note ?? null,
      createdAt: adjRes.rows[0].created_at.toISOString(),
      replayed: false
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    const pgErr = err as { code?: string; constraint?: string };
    if (input.requestId && pgErr.code === '23505' && String(pgErr.constraint ?? '').includes('request_id')) {
      const prior = await findAdjustmentByRequestId(pool, input.requestId);
      if (prior) return replayAdjustment(prior, input.variantId);
    }
    mapPgError(err, 'adjusting stock');
  } finally {
    client.release();
  }
}

type PriorAdjustment = {
  id: string;
  variant_id: string;
  product_id: string;
  sku: string;
  previous_quantity: number;
  new_quantity: number;
  delta: number;
  reason: string;
  note: string | null;
  created_at: Date;
};

async function findAdjustmentByRequestId(db: Pick<PoolClient, 'query'>, requestId: string) {
  const { rows } = await db.query<PriorAdjustment>(
    `SELECT sa.id::text, sa.variant_id, sa.product_id, v.sku, sa.previous_quantity, sa.new_quantity, sa.delta,
            sa.reason, sa.note, sa.created_at
       FROM stock_adjustments sa JOIN product_variants v ON v.id = sa.variant_id
      WHERE sa.request_id = $1`,
    [requestId]
  );
  return rows[0] ?? null;
}

function replayAdjustment(prior: PriorAdjustment, requestedVariantId: string) {
  if (prior.variant_id !== requestedVariantId) {
    throw ApiError.conflict('This request identifier was already used for a different variant.');
  }
  return {
    adjustmentId: prior.id,
    variantId: prior.variant_id,
    productId: prior.product_id,
    sku: prior.sku,
    previousQuantity: prior.previous_quantity,
    newQuantity: prior.new_quantity,
    delta: prior.delta,
    stockStatus: stockStatus(prior.new_quantity),
    reason: prior.reason,
    note: prior.note,
    createdAt: prior.created_at.toISOString(),
    replayed: true
  };
}

export async function listStockAdjustments(q: StockAdjustmentQuery) {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };
  if (q.variantId) where.push(`sa.variant_id = ${add(q.variantId)}`);
  if (q.productId) where.push(`sa.product_id = ${add(q.productId)}`);
  if (q.reason) where.push(`sa.reason = ${add(q.reason)}`);
  if (q.actor) where.push(`sa.actor_label ILIKE ${add(`%${escapeLike(q.actor)}%`)}`);
  if (q.q) {
    const term = add(`%${escapeLike(q.q)}%`);
    where.push(`(v.sku ILIKE ${term} OR p.name ILIKE ${term} OR sa.note ILIKE ${term})`);
  }
  if (q.from) where.push(`sa.created_at >= ${add(q.from)}::date`);
  if (q.to) where.push(`sa.created_at < (${add(q.to)}::date + 1)`);
  const filterSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limitParam = add(q.limit);
  const offsetParam = add(q.offset);

  const [rowsRes, countRes] = await Promise.all([
    pool.query<{
      id: string;
      variant_id: string;
      product_id: string;
      sku: string;
      product_name: string;
      previous_quantity: number;
      new_quantity: number;
      delta: number;
      reason: string;
      note: string | null;
      actor_label: string;
      created_at: Date;
      order_reference: string | null;
    }>(
      `SELECT
         sa.id::text, sa.variant_id, sa.product_id,
         v.sku, p.name AS product_name,
         sa.previous_quantity, sa.new_quantity, sa.delta,
         sa.reason, sa.note, sa.actor_label, sa.created_at, o.reference AS order_reference
       FROM stock_adjustments sa
       JOIN product_variants v ON v.id = sa.variant_id
       JOIN products p ON p.id = sa.product_id
       LEFT JOIN orders o ON o.id = sa.order_id
       ${filterSql}
       ORDER BY sa.created_at DESC, sa.id DESC
       LIMIT ${limitParam} OFFSET ${offsetParam}`,
      params
    ),
    pool.query<{ total: number }>(
      `SELECT count(*)::int AS total
         FROM stock_adjustments sa
         JOIN product_variants v ON v.id = sa.variant_id
         JOIN products p ON p.id = sa.product_id
         ${filterSql}`,
      params.slice(0, params.length - 2)
    )
  ]);

  return {
    items: rowsRes.rows.map((r) => ({
      id: r.id,
      variantId: r.variant_id,
      productId: r.product_id,
      sku: r.sku,
      productName: r.product_name,
      previousQuantity: r.previous_quantity,
      newQuantity: r.new_quantity,
      delta: r.delta,
      reason: r.reason,
      note: r.note,
      actorLabel: r.actor_label,
      orderReference: r.order_reference,
      createdAt: r.created_at.toISOString()
    })),
    meta: {
      total: countRes.rows[0].total,
      limit: q.limit,
      offset: q.offset
    }
  };
}

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

export async function listAdminOrders(q: AdminOrderListQuery) {
  const where: string[] = [];
  const params: unknown[] = [];
  const add = (value: unknown) => {
    params.push(value);
    return `$${params.length}`;
  };

  const tracking = await hasFulfilmentTracking();
  const stage = orderStageSql(tracking);

  if (q.status !== 'all') where.push(`o.status = ${add(q.status)}`);
  if (q.stage === 'awaiting_payment') where.push(AWAITING_PAYMENT_SQL);
  else if (q.stage === 'paid_to_process') where.push(PAID_TO_PROCESS_SQL);
  else if (q.stage !== 'all') where.push(`(${stage}) = ${add(q.stage)}`);
  if (q.payment !== 'all') where.push(`o.payment_status = ${add(q.payment)}`);
  where.push(...dateRangeSql('o.created_at', q, add));
  if (q.q) {
    const like = add(`%${escapeLike(q.q)}%`);
    where.push(`(
      o.reference ILIKE ${like} OR o.contact_name ILIKE ${like} OR o.contact_email ILIKE ${like} OR o.contact_phone ILIKE ${like}
      OR EXISTS (SELECT 1 FROM order_items si WHERE si.order_id = o.id AND (si.sku ILIKE ${like} OR si.product_name ILIKE ${like}))
    )`);
  }

  const filterSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limitParam = add(q.pageSize);
  const offsetParam = add((q.page - 1) * q.pageSize);

  const { rows } = await pool.query<{
    reference: string;
    contact_name: string;
    contact_email: string;
    contact_phone: string;
    status: OrderStatus;
    payment_status: string;
    currency: string;
    items_subtotal: string;
    fulfilment_method: string;
    fulfilment_label: string;
    country_code: string | null;
    contains_demo_items: boolean;
    item_count: number;
    items_summary: string | null;
    stage: OrderStage;
    handover_at: Date | null;
    fulfilment_charge: string | null;
    tax_amount: string | null;
    created_at: Date;
    updated_at: Date;
    total: number;
  }>(
    `SELECT
       o.reference,
       o.contact_name,
       o.contact_email,
       o.contact_phone,
       o.status,
       o.payment_status,
       o.currency,
       o.items_subtotal::text,
       o.fulfilment_method,
       f.label AS fulfilment_label,
       o.country_code,
       o.contains_demo_items,
       COALESCE(sum(oi.quantity), 0)::int AS item_count,
       string_agg(oi.quantity || ' x ' || oi.product_name || ' (' || oi.sku || ')', '; ' ORDER BY oi.created_at, oi.id) AS items_summary,
       ${stage} AS stage,
       ${tracking ? 'o.handover_at' : 'NULL::timestamptz'} AS handover_at,
       o.fulfilment_charge::text,
       o.tax_amount::text,
       o.created_at,
       o.updated_at,
       count(*) OVER ()::int AS total
     FROM orders o
     JOIN fulfilment_methods f ON f.code = o.fulfilment_method
     LEFT JOIN order_items oi ON oi.order_id = o.id
     ${filterSql}
     GROUP BY o.id, f.label
     ORDER BY o.created_at DESC, o.id
     LIMIT ${limitParam} OFFSET ${offsetParam}`,
    params
  );

  const total = rows[0]?.total ?? 0;
  return {
    items: rows.map((r) => ({
      reference: r.reference,
      contactName: r.contact_name,
      contactEmail: r.contact_email,
      contactPhone: r.contact_phone,
      status: r.status,
      paymentStatus: r.payment_status,
      currency: r.currency.trim(),
      itemsSubtotal: r.items_subtotal,
      fulfilmentMethod: r.fulfilment_method,
      fulfilmentLabel: r.fulfilment_label,
      countryCode: r.country_code,
      containsDemoItems: r.contains_demo_items,
      itemCount: r.item_count,
      itemsSummary: r.items_summary,
      stage: r.stage,
      handoverAt: r.handover_at?.toISOString() ?? null,
      fulfilmentCharge: r.fulfilment_charge,
      taxAmount: r.tax_amount,
      createdAt: r.created_at.toISOString(),
      updatedAt: r.updated_at.toISOString()
    })),
    meta: {
      page: q.page,
      pageSize: q.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / q.pageSize))
    }
  };
}

export async function getAdminOrder(reference: string, client?: PoolClient) {
  const db = client ?? pool;
  const { rows } = await db.query<{
    id: string;
    reference: string;
    status: OrderStatus;
    payment_status: string;
    currency: string;
    items_subtotal: string;
    fulfilment_charge: string | null;
    tax_amount: string | null;
    contact_name: string;
    contact_email: string;
    contact_phone: string;
    fulfilment_method: string;
    fulfilment_label: string;
    address_line1: string | null;
    address_line2: string | null;
    locality: string | null;
    administrative_area: string | null;
    postal_code: string | null;
    country_code: string | null;
    customer_notes: string | null;
    internal_fulfilment_note: string | null;
    handover_status: 'NOT_RECORDED' | 'RECORDED';
    handover_at: Date | null;
    handover_recorded_by_admin_id: string | null;
    handover_recorded_by_label: string | null;
    contains_demo_items: boolean;
    created_at: Date;
    updated_at: Date;
  }>(
    `SELECT
       o.*,
       o.items_subtotal::text,
       o.fulfilment_charge::text,
       o.tax_amount::text,
       f.label AS fulfilment_label
     FROM orders o
     JOIN fulfilment_methods f ON f.code = o.fulfilment_method
     WHERE o.reference = $1`,
    [reference]
  );

  const o = rows[0];
  if (!o) throw ApiError.notFound('Order not found.');

  const [itemsRes, historyRes, fulfilmentHistoryRes, restockRes] = await Promise.all([
    db.query<{
      id: string;
      product_id: string;
      variant_id: string;
      sku: string;
      product_name: string;
      option_values: Record<string, string>;
      unit_price: string;
      quantity: number;
      line_total: string;
      currency: string;
    }>(
      `SELECT id, product_id, variant_id, sku, product_name, option_values, unit_price::text, quantity, line_total::text, currency
       FROM order_items
       WHERE order_id = $1
       ORDER BY created_at, id`,
      [o.id]
    ),
    db.query<{
      id: string;
      status: OrderStatus;
      note: string | null;
      changed_by: string;
      created_at: Date;
    }>(
      `SELECT id::text, status, note, changed_by, created_at
       FROM order_status_history
       WHERE order_id = $1
       ORDER BY created_at DESC, id DESC`,
      [o.id]
    ),
    db.query<{
      id: string;
      activity_type: 'INTERNAL_NOTE_UPDATED' | 'HANDOVER_RECORDED';
      note: string | null;
      actor_admin_id: string | null;
      actor_label: string;
      created_at: Date;
    }>(
      `SELECT id::text, activity_type, note, actor_admin_id, actor_label, created_at
       FROM order_fulfilment_history
       WHERE order_id = $1
       ORDER BY created_at DESC, id DESC`,
      [o.id]
    ),
    // Linked restocks (0004+) and legacy restocks recorded before order_id existed (matched by note).
    db.query<{ sku: string; delta: number; created_at: Date; actor_label: string }>(
      `SELECT v.sku, sa.delta, sa.created_at, sa.actor_label
         FROM stock_adjustments sa JOIN product_variants v ON v.id = sa.variant_id
        WHERE sa.reason = 'order_cancelled'
          AND (sa.order_id = $1 OR (sa.order_id IS NULL AND sa.note = 'Restocked from cancelled order ' || $2))
        ORDER BY sa.created_at, sa.id`,
      [o.id, o.reference]
    )
  ]);

  const payments = await listOrderPayments(o.id, db);
  const emails = await listOrderEmails(o.reference, db);
  return {
    emails,
    id: o.id,
    reference: o.reference,
    status: o.status,
    allowedTransitions: ORDER_TRANSITIONS[o.status],
    paymentStatus: o.payment_status,
    payments,
    currency: o.currency.trim(),
    itemsSubtotal: o.items_subtotal,
    fulfilmentCharge: o.fulfilment_charge,
    taxAmount: o.tax_amount,
    contact: {
      name: o.contact_name,
      email: o.contact_email,
      phone: o.contact_phone
    },
    fulfilment: {
      method: o.fulfilment_method,
      label: o.fulfilment_label,
      address: o.address_line1
        ? {
            line1: o.address_line1,
            line2: o.address_line2,
            locality: o.locality,
            administrativeArea: o.administrative_area,
            postalCode: o.postal_code,
            countryCode: o.country_code
          }
        : null
    },
    internalFulfilment: {
      note: o.internal_fulfilment_note,
      handoverStatus: o.handover_status,
      handoverAt: o.handover_at?.toISOString() ?? null,
      handoverRecordedBy: o.handover_recorded_by_admin_id
        ? {
            id: o.handover_recorded_by_admin_id,
            label: o.handover_recorded_by_label
          }
        : null
    },
    notes: o.customer_notes,
    containsDemoItems: o.contains_demo_items,
    createdAt: o.created_at.toISOString(),
    updatedAt: o.updated_at.toISOString(),
    items: itemsRes.rows.map((i) => ({
      id: i.id,
      productId: i.product_id,
      variantId: i.variant_id,
      sku: i.sku,
      productName: i.product_name,
      optionValues: i.option_values,
      unitPrice: i.unit_price,
      quantity: i.quantity,
      lineTotal: i.line_total,
      currency: i.currency.trim()
    })),
    history: historyRes.rows.map((h) => ({
      id: h.id,
      status: h.status,
      note: h.note,
      changedBy: h.changed_by,
      createdAt: h.created_at.toISOString()
    })),
    fulfilmentHistory: fulfilmentHistoryRes.rows.map((h) => ({
      id: h.id,
      activityType: h.activity_type,
      note: h.note,
      actorAdminId: h.actor_admin_id,
      actorLabel: h.actor_label,
      createdAt: h.created_at.toISOString()
    })),
    stockRestoration: {
      restored: restockRes.rows.length > 0,
      items: restockRes.rows.map((r) => ({ sku: r.sku, quantity: r.delta, restoredAt: r.created_at.toISOString(), restoredBy: r.actor_label }))
    }
  };
}

export async function updateAdminOrderFulfilment(
  actor: AuthenticatedAdmin,
  reference: string,
  input: UpdateOrderFulfilmentBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string; reference: string; internal_fulfilment_note: string | null }>(
      'SELECT id, reference, internal_fulfilment_note FROM orders WHERE reference = $1 FOR UPDATE',
      [reference]
    );
    const order = rows[0];
    if (!order) throw ApiError.notFound('Order not found.');

    const nextNote = input.note?.trim() || null;
    if (order.internal_fulfilment_note !== nextNote) {
      await client.query(
        'UPDATE orders SET internal_fulfilment_note = $2 WHERE id = $1',
        [order.id, nextNote]
      );
      await client.query(
        `INSERT INTO order_fulfilment_history
           (order_id, activity_type, note, actor_admin_id, actor_label)
         VALUES ($1, 'INTERNAL_NOTE_UPDATED', $2, $3, $4)`,
        [order.id, nextNote, actor.id, actor.email]
      );
      await recordAuditLog({
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'order.fulfilment_note_updated',
        entityType: 'order',
        entityId: order.id,
        metadata: {
          reference: order.reference,
          beforePresent: order.internal_fulfilment_note !== null,
          afterPresent: nextNote !== null
        },
        ipAddress
      }, client);
    }

    const updated = await getAdminOrder(order.reference, client);
    await client.query('COMMIT');
    return updated;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function recordAdminOrderHandover(
  actor: AuthenticatedAdmin,
  reference: string,
  input: RecordOrderHandoverBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{
      id: string;
      reference: string;
      handover_status: 'NOT_RECORDED' | 'RECORDED';
    }>(
      'SELECT id, reference, handover_status FROM orders WHERE reference = $1 FOR UPDATE',
      [reference]
    );
    const order = rows[0];
    if (!order) throw ApiError.notFound('Order not found.');
    if (order.handover_status === 'RECORDED') {
      throw ApiError.conflict('A handover has already been recorded for this order.');
    }

    await client.query(
      `UPDATE orders
       SET handover_status = 'RECORDED',
           handover_at = now(),
           handover_recorded_by_admin_id = $2,
           handover_recorded_by_label = $3
       WHERE id = $1`,
      [order.id, actor.id, actor.email]
    );
    await client.query(
      `INSERT INTO order_fulfilment_history
         (order_id, activity_type, note, actor_admin_id, actor_label)
       VALUES ($1, 'HANDOVER_RECORDED', $2, $3, $4)`,
      [order.id, input.note?.trim() || null, actor.id, actor.email]
    );
    await recordAuditLog({
      actorAdminId: actor.id,
      actorLabel: actor.email,
      action: 'order.handover_recorded',
      entityType: 'order',
      entityId: order.id,
      metadata: {
        reference: order.reference,
        handoverStatus: 'RECORDED',
        lifecycleStatusUnchanged: true
      },
      ipAddress
    }, client);

    const updated = await getAdminOrder(order.reference, client);
    await client.query('COMMIT');
    return updated;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    const pgErr = err as { code?: string; constraint?: string };
    if (pgErr.code === '23505' && String(pgErr.constraint ?? '').includes('handover')) {
      throw ApiError.conflict('A handover has already been recorded for this order.');
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function transitionAdminOrderStatus(
  actor: AuthenticatedAdmin,
  reference: string,
  input: UpdateOrderStatusBody,
  ipAddress: string | null
) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<{ id: string; reference: string; status: OrderStatus }>(
      'SELECT id, reference, status FROM orders WHERE reference = $1 FOR UPDATE',
      [reference]
    );
    const order = rows[0];
    if (!order) throw ApiError.notFound('Order not found.');

    if (order.status === input.status) {
      throw ApiError.conflict(`Order ${order.reference} is already in status ${order.status}.`);
    }
    const allowed = ORDER_TRANSITIONS[order.status];
    if (!allowed.includes(input.status)) {
      throw ApiError.badRequest(
        `Invalid status transition from ${order.status} to ${input.status}. Allowed: ${allowed.length ? allowed.join(', ') : 'none (terminal status)'}.`
      );
    }

    await client.query('UPDATE orders SET status = $2 WHERE id = $1', [order.id, input.status]);

    // Checkout reserves stock for every order request (orders.ts), and FULFILLED is terminal, so any
    // cancellable order still holds reserved units. Restore them unless the admin explicitly opts out.
    const restock = input.status === 'CANCELLED' && input.restockItems !== false;
    const historyNote =
      input.note ??
      (restock
        ? `Status updated from ${order.status} to CANCELLED; reserved stock restored.`
        : `Status updated from ${order.status} to ${input.status}.`);

    await client.query(
      `INSERT INTO order_status_history (order_id, status, note, changed_by)
       VALUES ($1, $2, $3, $4)`,
      [order.id, input.status, historyNote, actor.email]
    );

    if (input.status === 'CANCELLED') await queueOrderEmails(client, order.reference, 'ORDER_CANCELLED');
    const restocked = restock ? await restockOrder(client, order, { id: actor.id, label: actor.email }) : [];

    await recordAuditLog(
      {
        actorAdminId: actor.id,
        actorLabel: actor.email,
        action: 'order.status_changed',
        entityType: 'order',
        entityId: order.id,
        metadata: {
          reference: order.reference,
          before: { status: order.status },
          after: { status: input.status },
          note: input.note ?? null,
          stockRestored: restock,
          restockedCount: restocked.length,
          restocked: restocked.map((r) => ({ sku: r.sku, delta: r.delta, newQuantity: r.newQuantity }))
        },
        ipAddress
      },
      client
    );

    const updated = await getAdminOrder(order.reference, client);
    await client.query('COMMIT');
    return { order: updated, restocked, stockRestored: restock };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    const pgErr = err as { code?: string; constraint?: string };
    if (pgErr.code === '23505' && String(pgErr.constraint ?? '').includes('order_restock')) {
      throw ApiError.conflict('Stock for this order has already been restored.');
    }
    throw err;
  } finally {
    client.release();
  }
}
