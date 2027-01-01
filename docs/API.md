# API

## Base URL

Browsers call the API through the website at `/api/*`. The Next.js server forwards to `API_ORIGIN` (development default `http://localhost:4000`). See `docs/DEPLOYMENT.md`.

## Current endpoints

- `GET /api/health` — confirms the API is running
- `GET /api/health/ready` — confirms the database answers (`503` otherwise)

While `STORE_ORDERS_ENABLED` is not `true`, `POST /api/store/cart/items` and `POST /api/store/orders` return `403 ORDERING_CLOSED` and `GET /api/store/fulfilment-methods` returns an empty list. Demonstration products are excluded from every public Store route unless `STORE_SHOW_DEMO_PRODUCTS=true`, which production refuses.

### Hotels (see `HOTELS_OPERATIONS.md`)

- `GET /api/site` — public contact details and whether apartments take requests, checkout takes payment and order emails are sent
- `GET /api/hotels` — published hotels; `meta.reservationsOpen`
- `GET /api/hotels/:slug` — one published hotel with images, accommodation categories and facilities
- `POST /api/hotel-reservations` — send a reservation request (`idempotencyKey`, `hotelSlug`, `roomTypeId?`, `checkIn`, `checkOut`, `guests`, `contact`, `specialRequests?`); `201`, or `200` for a repeat
- `GET /api/hotel-reservations/:reference` — the request, only with the access cookie set when it was sent
- `GET|POST /api/admin/hotels`, `GET|PATCH /api/admin/hotels/:id`
- `POST /api/admin/hotels/:id/room-types`, `PATCH|DELETE /api/admin/hotels/:id/room-types/:roomTypeId`
- `POST /api/admin/hotels/:id/images`, `POST …/images/upload`, `PATCH …/images/order`, `PATCH|DELETE …/images/:imageId`
- `GET /api/admin/hotel-reservations` (`q`, `status`, `hotelId`, `from`, `to`, `page`, `pageSize`), `GET|PATCH /api/admin/hotel-reservations/:id`
- `GET /api/admin/notifications` — the notification bell: the 20 latest events, and counts of orders, hotel requests, apartment requests and enquiries waiting for an answer

### Apartments (see `APARTMENTS_OPERATIONS.md`)

- `GET /api/apartments` — published apartments; `meta.reservationsOpen`
- `GET /api/apartments/:slug` — one published apartment with images, property details and facilities
- `POST /api/apartment-reservations` — send a reservation request (`idempotencyKey`, `apartmentSlug`, `checkIn`, `checkOut`, `guests`, `contact`, `specialRequests?`); `201`, or `200` for a repeat
- `GET /api/apartment-reservations/:reference` — the request, only with the access cookie set when it was sent
- `GET|POST /api/admin/apartments`, `GET|PATCH /api/admin/apartments/:id`
- `POST /api/admin/apartments/:id/images`, `POST …/images/upload`, `PATCH …/images/order`, `PATCH|DELETE …/images/:imageId`
- `GET /api/admin/apartment-reservations` (`q`, `status`, `apartmentId`, `from`, `to`, `page`, `pageSize`), `GET|PATCH /api/admin/apartment-reservations/:id`

## Planned endpoints

- `GET /api/products`
- `GET /api/products/:slug`
- `POST /api/cart`
- `GET /api/cart`
- `POST /api/orders`
- `POST /api/auth/login`
- `POST /api/admin/login`

## Request conventions

- All JSON payloads should validate against Zod schemas
- All sensitive endpoints should use authentication and authorization
- Errors should return structured payloads with clear status codes

## Response conventions (implemented in `apps/server/src/lib/http.ts`)

- Success: `{ "data": … , "meta"?: { … } }` (lists put pagination in `meta`: `page`, `pageSize`, `total`).
- Error: `{ "error": { "code": "BAD_REQUEST" | "UNAUTHORIZED" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "INTERNAL_ERROR", "message": "…", "details"?: [ { "path", "message" } ] } }`.
- Money is `{ "amount": "245.0000", "currency": "XXX" }`, a decimal string plus an ISO 4217 code; never a float.
- Currency codes sent to the API are trimmed, upper-cased and checked against the current ISO 4217 list (`apps/server/src/lib/currency.ts`). `ghs` becomes `GHS`; withdrawn (`GHC`), unknown, fund, metal, testing and no-currency codes return 400 with `path: "currency"`.
- Dates are ISO 8601 (`YYYY-MM-DD` for stay dates; UTC timestamps otherwise).
- Unknown `/api` routes return 404 in this envelope. Malformed JSON returns 400.
- CORS: only origins listed in `CORS_ORIGINS` may send credentialed requests.

The full proposed endpoint list for the expansion is in `docs/PHASE_2A_ASSESSMENT.md` §6.

## Store API (Phase 2B, implemented — `apps/server/src/store`)

Browsers reach these routes through the Next.js `/api` proxy, so cookies are first-party.

| Method | Path | Notes |
|---|---|---|
| GET | `/api/store/categories` | Groups with their categories and published product counts |
| GET | `/api/store/products` | `category` (category or group slug), `q`, `sort` (featured, price-asc, price-desc, newest, name), `availability` (all, in-stock), `minPrice`, `maxPrice`, `opt[<key>]=<value>`, `page`, `pageSize` (≤ 48). `meta` has pagination and facets. |
| GET | `/api/store/products/:slug` | Variants (price, stock status, max quantity), images, options, specifications, related products. Unpublished → 404 |
| GET | `/api/store/fulfilment-methods` | Enabled methods only (configuration) |
| GET | `/api/store/cart` | Server-priced cart with per-line issues and `canCheckout`. Never creates a cart |
| POST | `/api/store/cart/items` | `{ variantId, quantity, mode? }`. `mode: "add"` (default) adds to the line; `mode: "ensure"` (Buy Now) makes sure at least `quantity` is there, so repeating it changes nothing. Creates the `urj_cart` HttpOnly cookie on first use; every change renews it for 30 days |
| PATCH | `/api/store/cart/items/:itemId` | `{ quantity?, variantId? }`. Variant switch must stay within the same product; merges duplicate lines |
| DELETE | `/api/store/cart/items/:itemId` | |
| POST | `/api/store/orders` | `{ idempotencyKey, contact, fulfilmentMethod, address?, notes?, expectedSubtotal?, expectedTotal? }`. Creates an order; `paymentStatus` is `AWAITING_PAYMENT` when it is to be paid online and `NOT_REQUESTED` otherwise. `expectedTotal` is required for online payment and checked like `expectedSubtotal`. `expectedSubtotal` is the total the customer was shown; if it differs from the server's, nothing is created (409, `reason: "total_changed"`). Sets `urj_order_<REF>` cookie |
| GET | `/api/store/cart/quote?method=` | What checkout will charge for the basket; `total` is `null` when nothing is paid online |
| POST | `/api/store/orders/:reference/pay` | Only with that order's access cookie. Returns `{ url }` of the Paystack page. `409` when it is already paid or cancelled, `502 PAYMENT_UNAVAILABLE` when Paystack cannot open one |
| POST | `/api/store/payments/paystack/webhook` | For Paystack only; refused without a valid `x-paystack-signature` |
| GET | `/api/store/orders/:reference` | Only with that order's access cookie; otherwise 404 |

Rules: prices and totals are computed only by PostgreSQL; client-sent prices are ignored. Stock is checked on add, update and order. The line quantity limit is 10. Mutations reject foreign `Origin` headers. Rate limits per visitor: browse 1500, cart 300, orders 10 per 15 minutes. Only valid order submissions count towards the 10; invalid ones count towards the cart limit. Any request containing a NUL character returns 400. Errors use the standard envelope; stock conflicts return 409 with `details`.
