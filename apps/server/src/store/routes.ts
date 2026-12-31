import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { asyncHandler, sendData, validate } from '../lib/http.js';
import { cookieOptions, newToken, readCookie, requireAllowedOrigin } from '../lib/security.js';
import { addItem, assertOrderingEnabled, CART_COOKIE, CART_COOKIE_DAYS, createCart, findCartId, quoteCart, removeItem, updateItem, viewCart } from './cart.js';
import { getProduct, listCategories, listFulfilmentMethods, listProducts } from './catalogue.js';
import { paystackWebhookRouter } from '../payments/routes.js';
import { startPayment } from '../payments/payments.js';
import { env } from '../config/env.js';
import { assertOrderAccess, createOrder, getOrder, orderCookieName } from './orders.js';
import { createCustomerEnquiry } from './enquiries.js';
import {
  addCartItemBody,
  cartItemParams,
  createEnquiryBody,
  createOrderBody,
  orderParams,
  productListQuery,
  quoteQuery,
  slugParams,
  updateCartItemBody,
  type CreateOrderBody,
  type CreateEnquiryBody,
  type ProductListQuery
} from './schemas.js';

/*
 * /api/store — catalogue (public), cart (cookie), order requests (cookie + idempotency key).
 * Limits: browsing is generous; cart changes moderate; order submission strict.
 */

export const storeRouter = Router();

const limiter = (windowMinutes: number, max: number) =>
  rateLimit({ windowMs: windowMinutes * 60 * 1000, max, standardHeaders: true, legacyHeaders: false });

const browseLimit = limiter(15, 1500);
const cartLimit = limiter(15, 300);
const orderLimit = limiter(15, 10);
const enquiryLimit = limiter(15, 5);
const paymentLimit = limiter(15, 30);

const query = <T>(req: Request) => (req as Request & { validatedQuery: T }).validatedQuery;
/** Route parameters are validated by `validate('params', …)` before handlers run. */
const param = (req: Request, name: string) => String(req.params[name]);

/** Returns the cart id for this browser, creating a cart (and cookie) when `create` is true. */
async function resolveCart(req: Request, res: Response, create: boolean) {
  const token = readCookie(req, CART_COOKIE);
  const existing = await findCartId(token);
  // A change extends the cart for 30 days in the database, so the browser's copy of the token is extended too.
  if (existing && token && req.method !== 'GET') res.cookie(CART_COOKIE, token, cookieOptions(CART_COOKIE_DAYS));
  if (existing || !create) return existing;
  const fresh = newToken();
  const cartId = await createCart(fresh);
  res.cookie(CART_COOKIE, fresh, cookieOptions(CART_COOKIE_DAYS));
  return cartId;
}

storeRouter.use((_req, res, next) => {
  // Cart, order and personalised responses must never be cached by shared caches.
  res.setHeader('Cache-Control', 'no-store');
  next();
});

// ---- Catalogue ------------------------------------------------------------------------------

storeRouter.get(
  '/categories',
  browseLimit,
  asyncHandler(async (_req, res) => sendData(res, await listCategories()))
);

storeRouter.get(
  '/products',
  browseLimit,
  validate('query', productListQuery),
  asyncHandler(async (req, res) => {
    const result = await listProducts(query<ProductListQuery>(req));
    sendData(res, result.items, { meta: result.meta });
  })
);

storeRouter.get(
  '/products/:slug',
  browseLimit,
  validate('params', slugParams),
  asyncHandler(async (req, res) => sendData(res, await getProduct(param(req, 'slug'))))
);

storeRouter.get(
  '/fulfilment-methods',
  browseLimit,
  asyncHandler(async (_req, res) => sendData(res, await listFulfilmentMethods()))
);

storeRouter.post(
  '/enquiries',
  enquiryLimit,
  requireAllowedOrigin,
  validate('body', createEnquiryBody),
  asyncHandler(async (req, res) => {
    sendData(res, await createCustomerEnquiry(req.body as CreateEnquiryBody), { status: 201 });
  })
);

// ---- Cart -----------------------------------------------------------------------------------

storeRouter.get(
  '/cart',
  cartLimit,
  asyncHandler(async (req, res) => sendData(res, await viewCart(await resolveCart(req, res, false))))
);

storeRouter.post(
  '/cart/items',
  cartLimit,
  requireAllowedOrigin,
  validate('body', addCartItemBody),
  asyncHandler(async (req, res) => {
    assertOrderingEnabled();
    const cartId = (await resolveCart(req, res, true)) as string;
    await addItem(cartId, req.body.variantId, req.body.quantity, req.body.mode);
    sendData(res, await viewCart(cartId), { status: 201 });
  })
);

storeRouter.patch(
  '/cart/items/:itemId',
  cartLimit,
  requireAllowedOrigin,
  validate('params', cartItemParams),
  validate('body', updateCartItemBody),
  asyncHandler(async (req, res) => {
    const cartId = await resolveCart(req, res, false);
    if (!cartId) return sendData(res, await viewCart(null));
    await updateItem(cartId, param(req, 'itemId'), req.body);
    sendData(res, await viewCart(cartId));
  })
);

storeRouter.delete(
  '/cart/items/:itemId',
  cartLimit,
  requireAllowedOrigin,
  validate('params', cartItemParams),
  asyncHandler(async (req, res) => {
    const cartId = await resolveCart(req, res, false);
    if (cartId) await removeItem(cartId, param(req, 'itemId'));
    sendData(res, await viewCart(cartId));
  })
);

storeRouter.get(
  '/cart/quote',
  cartLimit,
  validate('query', quoteQuery),
  asyncHandler(async (req, res) => sendData(res, await quoteCart(await resolveCart(req, res, false), query<{ method?: string }>(req).method)))
);

// ---- Orders and payment -------------------------------------------------------------------------

storeRouter.post(
  '/orders',
  cartLimit,
  requireAllowedOrigin,
  validate('body', createOrderBody),
  // After validation, so correcting a form does not use up the strict order limit.
  orderLimit,
  asyncHandler(async (req, res) => {
    assertOrderingEnabled();
    const cartId = await resolveCart(req, res, false);
    const result = await createOrder(cartId, req.body as CreateOrderBody);
    res.cookie(orderCookieName(result.reference), result.accessToken, cookieOptions(90));
    sendData(
      res,
      { reference: result.reference, status: 'PENDING_REVIEW', paymentStatus: result.paymentStatus },
      { status: result.replayed ? 200 : 201 }
    );
  })
);

storeRouter.get(
  '/orders/:reference',
  cartLimit,
  validate('params', orderParams),
  asyncHandler(async (req, res) => {
    const reference = param(req, 'reference');
    sendData(res, await getOrder(reference, readCookie(req, orderCookieName(reference))));
  })
);

/** Opens Paystack's payment page for the browser that placed the order. */
storeRouter.post(
  '/orders/:reference/pay',
  paymentLimit,
  requireAllowedOrigin,
  validate('params', orderParams),
  asyncHandler(async (req, res) => {
    const reference = param(req, 'reference');
    await assertOrderAccess(reference, readCookie(req, orderCookieName(reference)));
    // An Origin header that reaches this point is one of ours, so the customer returns to the address they came from.
    sendData(res, { url: await startPayment(reference, req.headers.origin ?? env.corsOrigins[0]) });
  })
);

storeRouter.use(paystackWebhookRouter);
