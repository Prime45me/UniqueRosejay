import express, { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler, sendData, validate } from '../lib/http.js';
import { refreshOrderPayments } from '../payments/payments.js';
import { requireAllowedOrigin } from '../lib/security.js';
import { clearAdminSessionCookie, getAdminContext, loginAdmin, logoutAdmin, requireAdminAuth, requirePermission } from './auth.js';
import { changeOwnPassword, resetAdminPassword } from './credentials.js';
import { requestPasswordReset, resetPasswordByEmail } from './passwordResets.js';
import {
  adminIdParams,
  adminLoginBody,
  auditLogQuery,
  changeOwnPasswordBody,
  createAdminUserBody,
  forgotPasswordBody,
  resetAdminPasswordBody,
  resetPasswordByEmailBody,
  updateAdminUserBody,
  type AdminLoginBody,
  type AuditLogQuery,
  type ChangeOwnPasswordBody,
  type CreateAdminUserBody,
  type ForgotPasswordBody,
  type ResetAdminPasswordBody,
  type ResetPasswordByEmailBody,
  type UpdateAdminUserBody
} from './schemas.js';
import {
  createAdminUser,
  getAdminOverview,
  getAdminStoreSummary,
  listAdminUsers,
  listAuditFacets,
  listAuditLogs,
  updateAdminUser
} from './service.js';
import {
  addAdminProductImage,
  adjustAdminStock,
  createAdminProduct,
  createAdminVariant,
  getAdminOrder,
  getAdminProduct,
  listAdminCategories,
  listAdminCategoriesTree,
  createAdminCategory,
  reorderAdminCategories,
  updateAdminCategory,
  listAdminInventory,
  listAdminOrders,
  listAdminProducts,
  listStockAdjustments,
  removeAdminProductImage,
  deleteAdminProduct,
  reorderAdminProductImages,
  replaceAdminProductImageFile,
  recordAdminOrderHandover,
  updateAdminProductImage,
  uploadAdminProductImage,
  deleteTestOrder,
  transitionAdminOrderStatus,
  updateAdminOrderFulfilment,
  updateAdminProduct,
  updateAdminVariant
} from './storeOps.js';
import { exportInventory, exportOrders, exportProducts, getStoreReport } from './reports.js';
import { apartmentAdminRouter } from './apartmentRoutes.js';
import { hotelAdminRouter } from './hotelRoutes.js';
import { listOwnSessions, signOutEverywhere } from './sessions.js';
import { getAdminSettings, updateAdminSettings, updateSettingsBody, type UpdateSettingsBody } from './settings.js';
import { getAdminNotifications } from './notifications.js';
import { getAdminEnquiry, listAdminEnquiries, listAdminNotificationOutbox, updateAdminEnquiry } from './enquiries.js';
import {
  addProductImageBody,
  adminEnquiryListQuery,
  adminOrderListQuery,
  adminOrderRefParams,
  adminProductListQuery,
  adjustStockBody,
  createProductBody,
  createCategoryBody,
  createVariantBody,
  imageParams,
  inventoryListQuery,
  orderExportQuery,
  reorderImagesBody,
  reorderCategoriesBody,
  replaceImageQuery,
  reportQuery,
  updateImageBody,
  uploadImageQuery,
  stockAdjustmentQuery,
  updateEnquiryBody,
  recordOrderHandoverBody,
  updateOrderStatusBody,
  updateOrderFulfilmentBody,
  updateProductBody,
  updateCategoryBody,
  updateVariantBody,
  uuidIdParams,
  variantParams,
  type AddProductImageBody,
  type AdjustStockBody,
  type AdminOrderListQuery,
  type AdminProductListQuery,
  type CreateProductBody,
  type CreateCategoryBody,
  type CreateVariantBody,
  type InventoryListQuery,
  type OrderExportQuery,
  type ReportQuery,
  type ReorderImagesBody,
  type ReorderCategoriesBody,
  type ReplaceImageQuery,
  type UpdateImageBody,
  type UploadImageQuery,
  type StockAdjustmentQuery,
  type AdminEnquiryListQuery,
  type UpdateEnquiryBody,
  type RecordOrderHandoverBody,
  type UpdateOrderStatusBody,
  type UpdateOrderFulfilmentBody,
  type UpdateProductBody,
  type UpdateCategoryBody,
  type UpdateVariantBody
} from './storeOpsSchemas.js';

/*
 * /api/admin — centralized enterprise administration API.
 * Strictly authenticated via HttpOnly opaque server-side sessions (admin_sessions).
 * Never cache responses; CSRF-checked via Origin allowlist on mutations.
 */

export const adminRouter = Router();

const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Please wait and try again.' } }
});

const adminApiLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  standardHeaders: true,
  legacyHeaders: false
});

/**
 * Password changes and resets share one budget per signed-in administrator (not per IP), because both
 * check that administrator's current password. It runs after authentication, so the key cannot be forged.
 */
const passwordLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  keyGenerator: (req) => getAdminContext(req).admin.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many password attempts. Please wait and try again.' } }
});

/** Per visitor. Each account also has its own hourly limit on links (passwordResets.ts). */
const forgotPasswordLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests. Please wait 15 minutes and try again.' } }
});

const resetByEmailLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 12,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many password attempts. Please wait and try again.' } }
});

/** Exports read whole tables and are audited one by one, so each administrator has a separate, small budget. */
const exportLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => getAdminContext(req).admin.id,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many exports. Please wait and try again.' } }
});

/** Uploads are costlier than ordinary calls; cap them separately. */
const uploadLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many uploads. Please wait and try again.' } }
});

/*
 * Raw image body parser. It runs only AFTER authentication and permission checks, so an anonymous or
 * read-only caller can never make the server buffer an upload. The 5 MB cap matches media.ts; body-parser
 * rejects larger bodies with 413 before they are fully read.
 */
const rawImageBody = express.raw({ type: () => true, limit: '5mb' });

const query = <T>(req: Request) => (req as Request & { validatedQuery: T }).validatedQuery;

adminRouter.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  next();
});

// ---- Authentication -------------------------------------------------------------------------

adminRouter.post(
  '/auth/login',
  requireAllowedOrigin,
  loginLimit,
  validate('body', adminLoginBody),
  asyncHandler(async (req, res) => {
    const body = req.body as AdminLoginBody;
    const admin = await loginAdmin(req, res, body.email, body.password);
    sendData(res, { admin });
  })
);

adminRouter.post(
  '/auth/logout',
  requireAllowedOrigin,
  adminApiLimit,
  asyncHandler(async (req, res) => {
    await logoutAdmin(req, res);
    sendData(res, { signedOut: true });
  })
);

adminRouter.get(
  '/auth/me',
  adminApiLimit,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    sendData(res, { admin });
  })
);

adminRouter.post(
  '/auth/password',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  passwordLimit,
  validate('body', changeOwnPasswordBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const { sessionsRevoked } = await changeOwnPassword(admin, req.body as ChangeOwnPasswordBody, req.ip ?? null);
    clearAdminSessionCookie(res);
    sendData(res, { changed: true, sessionsRevoked });
  })
);

adminRouter.post(
  '/auth/forgot-password',
  requireAllowedOrigin,
  forgotPasswordLimit,
  validate('body', forgotPasswordBody),
  asyncHandler(async (req, res) => {
    requestPasswordReset((req.body as ForgotPasswordBody).email, req.ip ?? null);
    sendData(res, { accepted: true }, { status: 202 });
  })
);

adminRouter.post(
  '/auth/reset-password',
  requireAllowedOrigin,
  resetByEmailLimit,
  validate('body', resetPasswordByEmailBody),
  asyncHandler(async (req, res) => {
    await resetPasswordByEmail(req.body as ResetPasswordByEmailBody, req.ip ?? null);
    clearAdminSessionCookie(res);
    sendData(res, { changed: true });
  })
);

adminRouter.get(
  '/auth/sessions',
  adminApiLimit,
  requireAdminAuth,
  asyncHandler(async (req, res) => sendData(res, await listOwnSessions(getAdminContext(req))))
);

adminRouter.post(
  '/auth/sign-out-everywhere',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  asyncHandler(async (req, res) => {
    const result = await signOutEverywhere(getAdminContext(req), req.ip ?? null);
    clearAdminSessionCookie(res);
    sendData(res, result);
  })
);

// ---- Settings -------------------------------------------------------------------------------

adminRouter.get(
  '/settings',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('settings:read'),
  asyncHandler(async (_req, res) => sendData(res, await getAdminSettings()))
);

adminRouter.patch(
  '/settings',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('settings:manage'),
  validate('body', updateSettingsBody),
  asyncHandler(async (req, res) => sendData(res, await updateAdminSettings(getAdminContext(req).admin, req.body as UpdateSettingsBody, req.ip ?? null)))
);

// ---- Overview & Store -----------------------------------------------------------------------

adminRouter.get(
  '/overview',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('dashboard:read'),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    sendData(res, await getAdminOverview(admin));
  })
);

adminRouter.get(
  '/store/summary',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  asyncHandler(async (_req, res) => {
    sendData(res, await getAdminStoreSummary());
  })
);

// ---- Store operational management (Phase 3C) ------------------------------------------------

adminRouter.get(
  '/store/categories',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  asyncHandler(async (_req, res) => {
    sendData(res, await listAdminCategories());
  })
);

adminRouter.get(
  '/store/categories/tree',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  asyncHandler(async (_req, res) => {
    sendData(res, await listAdminCategoriesTree());
  })
);

adminRouter.post(
  '/store/categories',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('body', createCategoryBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const created = await createAdminCategory(admin, req.body as CreateCategoryBody, req.ip ? String(req.ip) : null);
    sendData(res, created, { status: 201 });
  })
);

adminRouter.patch(
  '/store/categories/order',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('body', reorderCategoriesBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const updated = await reorderAdminCategories(admin, req.body as ReorderCategoriesBody, req.ip ? String(req.ip) : null);
    sendData(res, updated);
  })
);

adminRouter.patch(
  '/store/categories/:id',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', uuidIdParams),
  validate('body', updateCategoryBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const updated = await updateAdminCategory(
      admin,
      String(req.params.id),
      req.body as UpdateCategoryBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, updated);
  })
);

adminRouter.get(
  '/store/products',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  validate('query', adminProductListQuery),
  asyncHandler(async (req, res) => {
    const result = await listAdminProducts(query<AdminProductListQuery>(req));
    sendData(res, result.items, { meta: result.meta });
  })
);

adminRouter.get(
  '/store/products/:id',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  validate('params', uuidIdParams),
  asyncHandler(async (req, res) => {
    sendData(res, await getAdminProduct(String(req.params.id)));
  })
);

adminRouter.post(
  '/store/products',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('body', createProductBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const created = await createAdminProduct(admin, req.body as CreateProductBody, req.ip ? String(req.ip) : null);
    sendData(res, created, { status: 201 });
  })
);

adminRouter.patch(
  '/store/products/:id',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', uuidIdParams),
  validate('body', updateProductBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const updated = await updateAdminProduct(
      admin,
      String(req.params.id),
      req.body as UpdateProductBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, updated);
  })
);

adminRouter.delete(
  '/store/products/:id',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', uuidIdParams),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    sendData(res, await deleteAdminProduct(admin, String(req.params.id), req.ip ? String(req.ip) : null));
  })
);

adminRouter.post(
  '/store/products/:id/images',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', uuidIdParams),
  validate('body', addProductImageBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const created = await addAdminProductImage(
      admin,
      String(req.params.id),
      req.body as AddProductImageBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, created, { status: 201 });
  })
);

adminRouter.post(
  '/store/products/:id/images/upload',
  requireAllowedOrigin,
  uploadLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', uuidIdParams),
  validate('query', uploadImageQuery),
  rawImageBody,
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const created = await uploadAdminProductImage(
      admin,
      String(req.params.id),
      req.body,
      req.headers['content-type'],
      query<UploadImageQuery>(req),
      req.ip ? String(req.ip) : null
    );
    sendData(res, created, { status: 201 });
  })
);

adminRouter.put(
  '/store/products/:id/images/:imageId/file',
  requireAllowedOrigin,
  uploadLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', imageParams),
  validate('query', replaceImageQuery),
  rawImageBody,
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const result = await replaceAdminProductImageFile(
      admin,
      String(req.params.id),
      String(req.params.imageId),
      req.body,
      req.headers['content-type'],
      query<ReplaceImageQuery>(req),
      req.ip ? String(req.ip) : null
    );
    sendData(res, result);
  })
);

adminRouter.patch(
  '/store/products/:id/images/order',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', uuidIdParams),
  validate('body', reorderImagesBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const images = await reorderAdminProductImages(admin, String(req.params.id), req.body as ReorderImagesBody, req.ip ? String(req.ip) : null);
    sendData(res, images);
  })
);

adminRouter.patch(
  '/store/products/:id/images/:imageId',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', imageParams),
  validate('body', updateImageBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const image = await updateAdminProductImage(
      admin,
      String(req.params.id),
      String(req.params.imageId),
      req.body as UpdateImageBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, image);
  })
);

adminRouter.delete(
  '/store/products/:id/images/:imageId',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', imageParams),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const result = await removeAdminProductImage(
      admin,
      String(req.params.id),
      String(req.params.imageId),
      req.ip ? String(req.ip) : null
    );
    sendData(res, result);
  })
);

adminRouter.post(
  '/store/products/:id/variants',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', uuidIdParams),
  validate('body', createVariantBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const created = await createAdminVariant(
      admin,
      String(req.params.id),
      req.body as CreateVariantBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, created, { status: 201 });
  })
);

adminRouter.patch(
  '/store/products/:id/variants/:variantId',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('params', variantParams),
  validate('body', updateVariantBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const updated = await updateAdminVariant(
      admin,
      String(req.params.id),
      String(req.params.variantId),
      req.body as UpdateVariantBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, updated);
  })
);

adminRouter.get(
  '/store/inventory',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  validate('query', inventoryListQuery),
  asyncHandler(async (req, res) => {
    const result = await listAdminInventory(query<InventoryListQuery>(req));
    sendData(res, result.items, { meta: result.meta });
  })
);

adminRouter.post(
  '/store/inventory/adjust',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:manage'),
  validate('body', adjustStockBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const result = await adjustAdminStock(admin, req.body as AdjustStockBody, req.ip ? String(req.ip) : null);
    sendData(res, result, { status: 201 });
  })
);

adminRouter.get(
  '/store/inventory/adjustments',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  validate('query', stockAdjustmentQuery),
  asyncHandler(async (req, res) => {
    const result = await listStockAdjustments(query<StockAdjustmentQuery>(req));
    sendData(res, result.items, { meta: result.meta });
  })
);

adminRouter.get(
  '/store/orders',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:read'),
  validate('query', adminOrderListQuery),
  asyncHandler(async (req, res) => {
    const result = await listAdminOrders(query<AdminOrderListQuery>(req));
    sendData(res, result.items, { meta: result.meta });
  })
);

adminRouter.get(
  '/store/orders/:reference',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:read'),
  validate('params', adminOrderRefParams),
  asyncHandler(async (req, res) => {
    await refreshOrderPayments(String(req.params.reference));
    sendData(res, await getAdminOrder(String(req.params.reference)));
  })
);

// ---- Reports & exports (Phase 3E.7) ---------------------------------------------------------

adminRouter.get(
  '/store/reports/summary',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  requirePermission('orders:read'),
  validate('query', reportQuery),
  asyncHandler(async (req, res) => sendData(res, await getStoreReport(query<ReportQuery>(req))))
);

const sendCsv = (res: Response, file: { filename: string; csv: string }) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
  res.send(file.csv);
};

adminRouter.get(
  '/store/exports/orders',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:read'),
  exportLimit,
  validate('query', orderExportQuery),
  // Customer contact details also need orders:manage; exportOrders checks it.
  asyncHandler(async (req, res) => sendCsv(res, await exportOrders(getAdminContext(req).admin, query<OrderExportQuery>(req), req.ip ?? null)))
);

adminRouter.get(
  '/store/exports/inventory',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  exportLimit,
  validate('query', inventoryListQuery),
  asyncHandler(async (req, res) => sendCsv(res, await exportInventory(getAdminContext(req).admin, query<InventoryListQuery>(req), req.ip ?? null)))
);

adminRouter.get(
  '/store/exports/products',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('store:read'),
  exportLimit,
  validate('query', adminProductListQuery),
  asyncHandler(async (req, res) => sendCsv(res, await exportProducts(getAdminContext(req).admin, query<AdminProductListQuery>(req), req.ip ?? null)))
);

adminRouter.get(
  '/enquiries',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:read'),
  validate('query', adminEnquiryListQuery),
  asyncHandler(async (req, res) => {
    const result = await listAdminEnquiries(query<AdminEnquiryListQuery>(req));
    sendData(res, result.items, { meta: result.meta });
  })
);

adminRouter.get(
  '/enquiries/:id',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:read'),
  validate('params', uuidIdParams),
  asyncHandler(async (req, res) => sendData(res, await getAdminEnquiry(String(req.params.id))))
);

adminRouter.patch(
  '/enquiries/:id',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:manage'),
  validate('params', uuidIdParams),
  validate('body', updateEnquiryBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const updated = await updateAdminEnquiry(admin, String(req.params.id), req.body as UpdateEnquiryBody, req.ip ? String(req.ip) : null);
    sendData(res, { enquiry: updated });
  })
);

adminRouter.get(
  '/notifications',
  adminApiLimit,
  requireAdminAuth,
  asyncHandler(async (req, res) => sendData(res, await getAdminNotifications(getAdminContext(req).admin)))
);

adminRouter.get(
  '/notification-outbox',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:read'),
  asyncHandler(async (_req, res) => sendData(res, await listAdminNotificationOutbox()))
);

adminRouter.delete(
  '/store/orders/:reference',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:manage'),
  validate('params', adminOrderRefParams),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    sendData(res, await deleteTestOrder(admin, String(req.params.reference), req.ip ? String(req.ip) : null));
  })
);

adminRouter.post(
  '/store/orders/:reference/status',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:manage'),
  validate('params', adminOrderRefParams),
  validate('body', updateOrderStatusBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const result = await transitionAdminOrderStatus(
      admin,
      String(req.params.reference),
      req.body as UpdateOrderStatusBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, result);
  })
);

adminRouter.patch(
  '/store/orders/:reference/fulfilment',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:manage'),
  validate('params', adminOrderRefParams),
  validate('body', updateOrderFulfilmentBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const updated = await updateAdminOrderFulfilment(
      admin,
      String(req.params.reference),
      req.body as UpdateOrderFulfilmentBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, { order: updated });
  })
);

adminRouter.post(
  '/store/orders/:reference/handover',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('orders:manage'),
  validate('params', adminOrderRefParams),
  validate('body', recordOrderHandoverBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const updated = await recordAdminOrderHandover(
      admin,
      String(req.params.reference),
      req.body as RecordOrderHandoverBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, { order: updated }, { status: 201 });
  })
);

// ---- Hotels and Apartments ------------------------------------------------------------------

adminRouter.use(hotelAdminRouter);
adminRouter.use(apartmentAdminRouter);

// ---- Administrators & Audit (super_admin) ---------------------------------------------------

adminRouter.get(
  '/users',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('admins:read'),
  asyncHandler(async (_req, res) => {
    sendData(res, await listAdminUsers());
  })
);

adminRouter.post(
  '/users',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('admins:manage'),
  validate('body', createAdminUserBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const created = await createAdminUser(admin, req.body as CreateAdminUserBody, req.ip ? String(req.ip) : null);
    sendData(res, created, { status: 201 });
  })
);

adminRouter.post(
  '/users/:id/password',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('admins:manage'),
  passwordLimit,
  validate('params', adminIdParams),
  validate('body', resetAdminPasswordBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    sendData(res, await resetAdminPassword(admin, String(req.params.id), req.body as ResetAdminPasswordBody, req.ip ?? null));
  })
);

adminRouter.patch(
  '/users/:id',
  requireAllowedOrigin,
  adminApiLimit,
  requireAdminAuth,
  requirePermission('admins:manage'),
  validate('params', adminIdParams),
  validate('body', updateAdminUserBody),
  asyncHandler(async (req, res) => {
    const { admin } = getAdminContext(req);
    const updated = await updateAdminUser(
      admin,
      String(req.params.id),
      req.body as UpdateAdminUserBody,
      req.ip ? String(req.ip) : null
    );
    sendData(res, updated);
  })
);

adminRouter.get(
  '/audit-logs',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('audit:read'),
  validate('query', auditLogQuery),
  asyncHandler(async (req, res) => {
    const q = query<AuditLogQuery>(req);
    const result = await listAuditLogs(q);
    sendData(res, result.items, { meta: result.meta });
  })
);

adminRouter.get(
  '/audit-logs/facets',
  adminApiLimit,
  requireAdminAuth,
  requirePermission('audit:read'),
  asyncHandler(async (_req, res) => {
    sendData(res, await listAuditFacets());
  })
);
