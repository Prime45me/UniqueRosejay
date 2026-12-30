import { z } from 'zod';
import { ORDER_STAGES } from './orderStages.js';
import { currencySchema } from '../lib/currency.js';

export const slugSchema = z
  .string()
  .trim()
  .min(1, 'Slug is required.')
  .max(120, 'Slug is too long.')
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, numbers, and single hyphens only.');

/** A product page lives at /store/<slug>, so a product cannot take the address of a Store page. */
const productSlugSchema = slugSchema.refine((slug) => !['basket', 'checkout'].includes(slug), 'This address is used by a Store page. Choose another slug.');

const moneyDecimalSchema = z
  .string()
  .trim()
  .regex(/^\d{1,13}(\.\d{1,4})?$/, 'Enter a valid non-negative decimal price (up to 4 decimal places).');

/*
 * Image sources must be same-site paths: either a bundled asset under /images/ or a file managed by
 * the media store under /api/media/products/. External URLs are refused because the public Store
 * renders images with next/image, which only allows configured hosts — an external URL would break the
 * public product page, and would let an administrator hotlink arbitrary third-party content.
 */
export const safeImageSrcSchema = z
  .string()
  .trim()
  .min(1, 'Image path is required.')
  .max(500)
  .refine(
    (v) =>
      (/^\/images\/[A-Za-z0-9._\-/]+\.(jpe?g|png|webp|avif)$/i.test(v) && !v.includes('..') && !v.includes('//')) ||
      /^\/api\/media\/products\/[0-9a-f-]{36}\.(jpg|png|webp)$/.test(v),
    'Use a site image path such as /images/urj/example.jpg, or upload a file.'
  );

export const nullableOptionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => (v === undefined ? undefined : v === '' ? null : v));

const specItemSchema = z.object({
  label: z.string().trim().min(1, 'Specification label is required.').max(80, 'Label is too long.'),
  value: z.string().trim().min(1, 'Specification value is required.').max(200, 'Value is too long.')
});

const specificationsSchema = z
  .array(specItemSchema)
  .max(40, 'A maximum of 40 specifications is allowed.')
  .superRefine((items, ctx) => {
    const seen = new Set<string>();
    items.forEach((item, index) => {
      const normalized = item.label.trim().toLowerCase();
      if (seen.has(normalized)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'label'],
          message: `Duplicate specification label "${item.label}".`
        });
      }
      seen.add(normalized);
    });
  });

const optionValueSchema = z.object({
  value: z.string().trim().min(1, 'Option value is required.').max(60, 'Option value is too long.'),
  hex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use a 6-digit hex colour (e.g. #4B5334).')
    .optional()
});

const optionDefinitionSchema = z
  .object({
    key: z
      .string()
      .trim()
      .regex(/^[a-z][a-z0-9_]{0,30}$/, 'Option key must start with a letter and use lowercase letters, numbers, or underscores.'),
    label: z.string().trim().min(1, 'Option name is required.').max(60, 'Option name is too long.'),
    display: z.enum(['pill', 'swatch']).default('pill'),
    values: z.array(optionValueSchema).min(1, 'Add at least one option value.').max(50, 'A maximum of 50 values per option is allowed.')
  })
  .superRefine((opt, ctx) => {
    const seen = new Set<string>();
    opt.values.forEach((val, index) => {
      const normalized = val.value.trim().toLowerCase();
      if (seen.has(normalized)) {
        ctx.addIssue({
          code: 'custom',
          path: ['values', index, 'value'],
          message: `Duplicate value "${val.value}" in option "${opt.label}".`
        });
      }
      seen.add(normalized);
    });
  });

const optionsListSchema = z
  .array(optionDefinitionSchema)
  .max(10, 'A maximum of 10 option groups is allowed.')
  .superRefine((items, ctx) => {
    const seenKeys = new Set<string>();
    items.forEach((item, index) => {
      const key = item.key.trim().toLowerCase();
      if (seenKeys.has(key)) {
        ctx.addIssue({
          code: 'custom',
          path: [index, 'key'],
          message: `Duplicate option key "${item.key}".`
        });
      }
      seenKeys.add(key);
    });
  });

const optionValueRenameSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/),
  from: z.string().trim().min(1).max(60),
  to: z.string().trim().min(1).max(60)
}).refine((rename) => rename.from !== rename.to, 'Choose a different option value.');

export const PRESENTATION_MODES = ['fashion', 'beauty', 'appliance', 'general'] as const;

export const createCategoryBody = z.object({
  parentId: z.string().uuid('Select a valid parent group.').nullable().optional(),
  name: z.string().trim().min(2, 'Category name is required.').max(120, 'Category name is too long.'),
  slug: slugSchema,
  description: z.string().trim().max(500, 'Description is too long.').default(''),
  presentationMode: z.enum(PRESENTATION_MODES).default('general'),
  imageSrc: safeImageSrcSchema.nullable().optional(),
  imageAlt: nullableOptionalText(300),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: z.boolean().default(true)
});

export const updateCategoryBody = z
  .object({
    parentId: z.string().uuid('Select a valid parent group.').nullable().optional(),
    name: z.string().trim().min(2, 'Category name is required.').max(120, 'Category name is too long.').optional(),
    slug: slugSchema.optional(),
    description: z.string().trim().max(500, 'Description is too long.').optional(),
    presentationMode: z.enum(PRESENTATION_MODES).optional(),
    imageSrc: safeImageSrcSchema.nullable().optional(),
    imageAlt: nullableOptionalText(300),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
    isActive: z.boolean().optional()
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Provide at least one field to update.'
  });

export const reorderCategoriesBody = z.object({
  parentId: z.string().uuid('Invalid parent group identifier.').nullable().default(null),
  categoryIds: z
    .array(z.string().uuid('Invalid category identifier.'))
    .min(1, 'Provide at least one category ID.')
    .max(200)
    .refine((ids) => new Set(ids).size === ids.length, 'Duplicate category IDs are not allowed.')
});

const optionValuesRecord = z.record(
  z.string().regex(/^[a-z][a-z0-9_]{0,30}$/),
  z.string().trim().min(1).max(80)
);

export const uuidIdParams = z.object({
  id: z.string().uuid('Invalid identifier.')
});

export const variantParams = z.object({
  id: z.string().uuid('Invalid product identifier.'),
  variantId: z.string().uuid('Invalid variant identifier.')
});

export const imageParams = z.object({
  id: z.string().uuid('Invalid product identifier.'),
  imageId: z.string().uuid('Invalid image identifier.')
});

export const adminOrderRefParams = z.object({
  reference: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^URJ-[A-Z0-9]{8}$/, 'Invalid order reference.')
});

export const adminProductListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: slugSchema.optional(),
  status: z.enum(['all', 'published', 'draft', 'archived']).default('all'),
  /** Based on active variants; archived products are left out unless `status` asks for them. */
  stockStatus: z.enum(['all', 'in_stock', 'low_stock', 'out_of_stock']).default('all'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(12)
});

export const createProductBody = z.object({
  categoryId: z.string().uuid('Select a category.'),
  name: z.string().trim().min(2, 'Product name is required.').max(200),
  slug: productSlugSchema,
  shortDescription: z.string().trim().max(400).default(''),
  description: z.string().trim().max(5000).default(''),
  editorialNote: nullableOptionalText(600),
  highlightSpec: nullableOptionalText(120),
  careNotes: nullableOptionalText(1000),
  specifications: specificationsSchema.default([]),
  options: optionsListSchema.default([]),
  currency: currencySchema,
  basePrice: moneyDecimalSchema,
  isPublished: z.boolean().default(false),
  isFeatured: z.boolean().default(false),
  isDemo: z.boolean().default(false),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  initialVariant: z
    .object({
      sku: z.string().trim().min(1, 'SKU is required.').max(64),
      optionValues: optionValuesRecord.default({}),
      priceOverride: moneyDecimalSchema.nullable().optional(),
      stockQuantity: z.coerce.number().int().min(0).max(1000000).default(0)
    })
    .optional(),
  initialImage: z
    .object({
      src: safeImageSrcSchema,
      alt: z.string().trim().min(1, 'Alt text is required.').max(300),
      width: z.coerce.number().int().min(1).max(10000).default(1200),
      height: z.coerce.number().int().min(1).max(10000).default(900),
      focalPoint: nullableOptionalText(40)
    })
    .optional()
});

export const updateProductBody = z
  .object({
    categoryId: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(200).optional(),
    slug: productSlugSchema.optional(),
    shortDescription: z.string().trim().max(400).optional(),
    description: z.string().trim().max(5000).optional(),
    editorialNote: nullableOptionalText(600),
    highlightSpec: nullableOptionalText(120),
    careNotes: nullableOptionalText(1000),
    specifications: specificationsSchema.optional(),
    options: optionsListSchema.optional(),
    optionValueRenames: z.array(optionValueRenameSchema).max(50).optional(),
    currency: currencySchema.optional(),
    basePrice: moneyDecimalSchema.optional(),
    isPublished: z.boolean().optional(),
    isFeatured: z.boolean().optional(),
    isDemo: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(9999).optional(),
    archived: z.boolean().optional()
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Provide at least one field to update.'
  })
  .superRefine((data, ctx) => {
    if (data.optionValueRenames?.length && data.options === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['optionValueRenames'],
        message: 'Provide the updated product options with option value renames.'
      });
    }
    const seen = new Set<string>();
    data.optionValueRenames?.forEach((rename, index) => {
      const source = `${rename.key}:${rename.from.toLowerCase()}`;
      if (seen.has(source)) {
        ctx.addIssue({
          code: 'custom',
          path: ['optionValueRenames', index],
          message: 'An option value may only be renamed once per update.'
        });
      }
      seen.add(source);
    });
  });

export const addProductImageBody = z.object({
  src: safeImageSrcSchema,
  alt: z.string().trim().min(1, 'Image alt text is required.').max(300),
  width: z.coerce.number().int().min(1).max(10000).default(1200),
  height: z.coerce.number().int().min(1).max(10000).default(900),
  focalPoint: nullableOptionalText(40),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0)
});

export const uploadImageQuery = z.object({
  alt: z.string().trim().min(1, 'Image alt text is required.').max(300),
  focalPoint: nullableOptionalText(40),
  sortOrder: z.coerce.number().int().min(0).max(999).optional()
});

export const updateImageBody = z
  .object({
    alt: z.string().trim().min(1, 'Image alt text is required.').max(300).optional(),
    focalPoint: nullableOptionalText(40)
  })
  .refine((data) => data.alt !== undefined || data.focalPoint !== undefined, {
    message: 'Provide alt text or a focal point to update.'
  });

export const replaceImageQuery = z.object({
  alt: z.string().trim().min(1).max(300).optional()
});

export const reorderImagesBody = z.object({
  imageIds: z
    .array(z.string().uuid('Invalid image identifier.'))
    .min(1, 'Provide the image order.')
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length, 'Each image may appear only once.')
});

export const createVariantBody = z.object({
  sku: z.string().trim().min(1, 'SKU is required.').max(64),
  optionValues: optionValuesRecord.default({}),
  priceOverride: moneyDecimalSchema.nullable().optional(),
  stockQuantity: z.coerce.number().int().min(0, 'Stock cannot be negative.').max(1000000).default(0),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0)
});

export const updateVariantBody = z
  .object({
    sku: z.string().trim().min(1).max(64).optional(),
    optionValues: optionValuesRecord.optional(),
    priceOverride: moneyDecimalSchema.nullable().optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(999).optional()
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'Provide at least one field to update.'
  });

export const STOCK_ADJUSTMENT_REASONS = [
  'restock',
  'manual_correction',
  'damaged',
  'returned',
  'order_cancelled',
  'other'
] as const;

/** 'order_cancelled' is reserved for the order workflow; administrators cannot forge it manually. */
export const MANUAL_STOCK_ADJUSTMENT_REASONS = [
  'restock',
  'manual_correction',
  'damaged',
  'returned',
  'other'
] as const;

const isoDate = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a YYYY-MM-DD date.')
  .refine((v) => !Number.isNaN(Date.parse(`${v}T00:00:00Z`)), 'Invalid date.');

export const inventoryListQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: slugSchema.optional(),
  stockStatus: z.enum(['all', 'in_stock', 'low_stock', 'out_of_stock']).default('all'),
  variantStatus: z.enum(['all', 'active', 'inactive']).default('all'),
  includeArchived: z.enum(['true', 'false']).default('false'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(20)
});

export const adjustStockBody = z.object({
  variantId: z.string().uuid('Select a variant.'),
  mode: z.enum(['set', 'delta']),
  value: z.coerce.number().int().min(-1000000).max(1000000),
  reason: z.enum(MANUAL_STOCK_ADJUSTMENT_REASONS, { message: 'Choose a reason for this adjustment.' }),
  note: nullableOptionalText(500),
  /** Client-generated per intended adjustment; a retry with the same id is applied at most once. */
  requestId: z.string().uuid('Invalid request identifier.').optional()
});

export const stockAdjustmentQuery = z.object({
  variantId: z.string().uuid().optional(),
  productId: z.string().uuid().optional(),
  q: z.string().trim().max(100).optional(),
  reason: z.enum(STOCK_ADJUSTMENT_REASONS).optional(),
  actor: z.string().trim().max(254).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  offset: z.coerce.number().int().min(0).max(10000).default(0)
});

export const ORDER_STATUSES = ['PENDING_REVIEW', 'CONFIRMED', 'FULFILLED', 'CANCELLED'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ['NOT_REQUESTED', 'AWAITING_PAYMENT', 'PAID', 'REFUNDED'] as const;

const dateRange = { from: isoDate.optional(), to: isoDate.optional() };
const rangeInOrder = (value: { from?: string; to?: string }) => !value.from || !value.to || value.from <= value.to;
const rangeError = { message: 'The start date must be on or before the end date.', path: ['from'] };

const orderFilters = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(['all', ...ORDER_STATUSES]).default('all'),
  /** Operational stage (orderStages.ts), or one of the two payment work queues. */
  stage: z.enum(['all', ...ORDER_STAGES, 'awaiting_payment', 'paid_to_process']).default('all'),
  payment: z.enum(['all', ...PAYMENT_STATUSES]).default('all'),
  ...dateRange,
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(15)
});

export const adminOrderListQuery = orderFilters.refine(rangeInOrder, rangeError);
export const orderExportQuery = orderFilters
  .extend({ includeCustomer: z.enum(['true', 'false']).default('false') })
  .refine(rangeInOrder, rangeError);
export const reportQuery = z.object(dateRange).refine(rangeInOrder, rangeError);

export const updateOrderStatusBody = z.object({
  status: z.enum(ORDER_STATUSES),
  note: nullableOptionalText(500),
  /**
   * Checkout reserves (deducts) stock when an order request is placed, so cancelling an unfulfilled
   * order restores it by default. Pass false only when the goods cannot be resold; a note is required.
   */
  restockItems: z.boolean().optional()
}).superRefine((data, ctx) => {
  if (data.status === 'CANCELLED' && data.restockItems === false && !data.note) {
    ctx.addIssue({ code: 'custom', path: ['note'], message: 'Explain why reserved stock is not being restored.' });
  }
  if (data.status !== 'CANCELLED' && data.restockItems !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['restockItems'], message: 'Stock restoration only applies to cancellations.' });
  }
});

export const updateOrderFulfilmentBody = z.object({
  note: z.string().trim().max(2000, 'Fulfilment note must be 2000 characters or fewer.').nullable()
});

export const recordOrderHandoverBody = z.object({
  note: z.string().trim().max(2000, 'Handover note must be 2000 characters or fewer.').optional()
});

export const adminEnquiryListQuery = z.object({
  q: z.string().trim().max(120).optional(),
  status: z.enum(['all', 'NEW', 'IN_PROGRESS', 'RESOLVED']).default('all'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  pageSize: z.coerce.number().int().min(1).max(50).default(15)
});

export const updateEnquiryBody = z.object({
  status: z.enum(['NEW', 'IN_PROGRESS', 'RESOLVED']).optional(),
  internalNotes: z.string().trim().max(4000, 'Internal notes must be 4000 characters or fewer').nullable().optional()
}).refine((value) => value.status !== undefined || value.internalNotes !== undefined, {
  message: 'Provide a status or internal notes'
});

export type CreateCategoryBody = z.infer<typeof createCategoryBody>;
export type UpdateCategoryBody = z.infer<typeof updateCategoryBody>;
export type ReorderCategoriesBody = z.infer<typeof reorderCategoriesBody>;
export type AdminProductListQuery = z.infer<typeof adminProductListQuery>;
export type CreateProductBody = z.infer<typeof createProductBody>;
export type UpdateProductBody = z.infer<typeof updateProductBody>;
export type AddProductImageBody = z.infer<typeof addProductImageBody>;
export type CreateVariantBody = z.infer<typeof createVariantBody>;
export type UpdateVariantBody = z.infer<typeof updateVariantBody>;
export type InventoryListQuery = z.infer<typeof inventoryListQuery>;
export type AdjustStockBody = z.infer<typeof adjustStockBody>;
export type StockAdjustmentQuery = z.infer<typeof stockAdjustmentQuery>;
export type AdminOrderListQuery = z.infer<typeof adminOrderListQuery>;
export type OrderExportQuery = z.infer<typeof orderExportQuery>;
export type ReportQuery = z.infer<typeof reportQuery>;
export type UpdateOrderStatusBody = z.infer<typeof updateOrderStatusBody>;
export type UpdateOrderFulfilmentBody = z.infer<typeof updateOrderFulfilmentBody>;
export type RecordOrderHandoverBody = z.infer<typeof recordOrderHandoverBody>;
export type AdminEnquiryListQuery = z.infer<typeof adminEnquiryListQuery>;
export type UpdateEnquiryBody = z.infer<typeof updateEnquiryBody>;
export type UploadImageQuery = z.infer<typeof uploadImageQuery>;
export type UpdateImageBody = z.infer<typeof updateImageBody>;
export type ReplaceImageQuery = z.infer<typeof replaceImageQuery>;
export type ReorderImagesBody = z.infer<typeof reorderImagesBody>;
