# Phase 2 Integration Progress

Design integration of the Google AI Studio reference into `apps/web`. Backend, database and dependencies were not changed for Phase 2.

## Routes

`/`, `/store` (`?category=`), `/hotels`, `/apartments` (`?arrangement=`), `/about`, `/contact`, and a styled 404.

## Files

- Modified: `app/layout.tsx`, `app/page.tsx`, `app/globals.css`, `tailwind.config.ts`
- Removed: `components/SiteHeader.tsx` (replaced by `components/layout/SiteHeader.tsx`)
- Created: the other route pages, `app/not-found.tsx`, `app/icon.svg`, `components/{ui,layout,store,stays}/*`, `lib/{types,site,content}.ts`, `lib/demo/*`, `public/images/urj/*` (14 images)

## Verification (2026-11-22)

| Check | Result |
|---|---|
| Frontend and backend TypeScript | Passed |
| Frontend and backend production builds | Passed (frontend re-run on final code) |
| `npm audit`, `npm audit --omit=dev` | 0 vulnerabilities |
| Routes, internal links (16), images (14) over HTTP | Passed, before the final visual fixes |
| Horizontal overflow at 375, 768, 1024, 1440 px | None, before the final visual fixes |
| Mobile menu open, Escape, focus return, close on navigation | Passed, before the final visual fixes |
| Browser console | Only a missing favicon (404); `app/icon.svg` was then added |

The final visual fixes (overlay contrast, apartment metric cells, Future Categories width, site icon) were compiled and built but not re-inspected in a browser, as checks were stopped at the user's request.

Builds also failed along the way: once from low machine memory, once on a circular `@apply` (fixed), once on incomplete `.next` output after that failure (fixed by a clean build), and once when the network dropped.

## Known limitations

- The build downloads Google Fonts, so it needs network access. Self-hosting the font files would remove this.
- Images carry third-party-looking marks: POLARIS / RUGGED TRAIL (ice chest), AETHEL (washing machine), AVENUE (hotel). The apartment view shows a recognisable London skyline. Replace them before launch.
- No product, hotel or apartment detail pages, search or sorting. The contact form is a disabled preview.
- Commit 3d58f4a contains a circular `@apply` that does not build; the following commit fixes it.
- No Phase 3 work (cart, checkout, payments, bookings, authentication, admin, uploads, migrations) was started.

## Phase 2A — 2026-11-26

- Assessment written: `docs/PHASE_2A_ASSESSMENT.md`.
- Server: root `.env` loading, `CORS_ORIGINS` allowlist, production `JWT_SECRET` guard, JSON error envelope and 404, `validate()` middleware, migration runner (`db:migrate`, `db:status`); removed unused `lib/validation.ts` (it had a floating-point price).
- Verified: server type check and build pass; health returns 200; unknown route returns a JSON 404; malformed JSON returns 400; a disallowed origin gets no CORS header; `localhost:3000` is allowed.
- Not verified: migrations, because the database cannot be reached with the current `.env` (`ECONNREFUSED` on 5432; on 5001 the password is rejected).

## Phase 2B — Store (2026-11-26)

Implemented: catalogue API (categories, search, filters, sort, pagination, facets, detail, related), server-side cart, order requests, migration `0001_store`, demo seed, `/store` rebuilt on the API, `/store/[slug]`, cart drawer and header Bag, `/store/checkout`, `/store/orders/[reference]`, loading and error states.

Verification against a disposable PostgreSQL 18 instance (the local URJ database is still unreachable with the `.env` credentials):
- `npm run test:store -w apps/server`: 26/26 API checks, including concurrency for the last unit, idempotency, price tampering, foreign-item access, stock conflicts and validation.
- Browser journey (headless Edge, production builds): 37/37 checks, covering discovery, filters, variant selection, cart operations and persistence, validation, submission, confirmation, database persistence and no overflow at 375, 768 and 1024 px. No console errors or warnings.
- Type checks and production builds pass for both apps.

Not verified: real payment (none exists), email notifications (none exist), the migration on the URJ database.

## Validation — 2026-12-08

- Backend and frontend TypeScript checks passed.
- Backend and frontend production builds passed.
- A Next.js core-web-vitals ESLint configuration was added under `apps/web`; it replaces the prior interactive lint setup prompt.
- The health route returned HTTP 200 and `/store` returned HTTP 200 while the local apps were running.
- The live browser Store view reached the Store error boundary because PostgreSQL was unreachable on `localhost:5432`. This matches the existing database blocker, not a frontend compilation failure.
- The Store integration suite was not rerun because `TEST_DATABASE_URL` was not configured.

## Phase 3A — PostgreSQL connectivity and Store integration (2026-12-18)

### Environment and database isolation

- PostgreSQL `18.6` is running on port `5001` (`postgres`). The earlier `5432` port mismatch and `28P01` password mismatch are resolved.
- App database `uniquerosejay`: migration `0001_store.sql` applied (`Applied: 1. Pending: 0.`, `2026-12-18T04:03:41.138Z`), demo catalogue seeded (`8` categories, `9` products incl. `1` unpublished draft, `47` variants, `12` images, `2` fulfilment methods, `1` cart / `1` item, `0` orders, total stock `199`). Left completely untouched during live verification.
- Test database `uniquerosejay_test`: isolated disposable DB on the same server (`0001_store.sql` + demo seed applied). Prior baseline before live verification: `6` carts, `4` cart items, `2` orders, `3` order items, `2` history rows, total stock `192`.
- Isolated verification servers started on `http://localhost:4010` (backend → `uniquerosejay_test`, `CORS_ORIGINS=http://localhost:3010,http://127.0.0.1:3010`) and `http://localhost:3010` (frontend, `API_ORIGIN=http://localhost:4010`); pre-existing dev servers on `4000`/`3000` were untouched. Test servers `4010`/`3010` were stopped after browser verification.

### Store integration test suite

- Prior corrected run of `npm run test:store --workspace apps/server` against `uniquerosejay_test`: **26/26 checks passed**, exit code `0`, no lingering backend listener.
- Not re-run in this verification pass because no source code was modified.

### Live backend API verification (`http://localhost:4010` → `uniquerosejay_test`)

| Endpoint | HTTP | Result |
|---|---|---|
| `GET /api/health` | `200` | `status: "ok"`, `service: "uniquerosejay-server"` |
| `GET /api/store/categories` | `200` | `2` groups (`fashion-beauty`, `home-appliances`), `6` leaf categories, `8` total nodes |
| `GET /api/store/products` | `200` | `8` published demo products (`meta.total: 8`, `page: 1`, `totalPages: 1`, `currencies: ["USD"]`, `0` unpublished leaked) |
| `GET /api/store/products/chestnut-body-wave-lace-wig` | `200` | `Chestnut Body-Wave Lace Wig`, `USD 380.0000–440.0000`, `9` variants, `2` images, `3` related, `isDemo: true` |
| `GET /api/store/cart` | `200` | Empty cart (`itemCount: 0`, `currency: null`, `subtotal: null`, `canCheckout: false`, `issues: []`) |
| `GET /api/store/products/unpublished-draft-product` | `404` | Unpublished draft is not exposed publicly |
| `GET /api/store/products/nonexistent-product-check` | `404` | Unknown slug returns 404 |
| `POST /api/store/cart/items` → `DELETE` probe | `201` / `200` | Wrote to `uniquerosejay_test` only (`carts` 6→7, `cart_items` 4→5); `uniquerosejay` stayed `1`/`1` |

All `7` distinct product image URLs served HTTP `200` (`image/jpeg`) from `http://localhost:3010`.

### Live browser verification (`http://localhost:3010` → `uniquerosejay_test`)

- **Store landing (`/store`):** HTTP `200`, no errors, preview banner and branding present, `8` published demo products rendered. Category filtering verified (`Fashion & Beauty` → `4`, `Wigs` → `1`, `All` → `8`). `Compact Ice Chest` (`image: null`) rendered placeholder fallback (`role="img"`, `"Photograph to be supplied"`, `"Out of stock"`). No horizontal overflow at `1280×800` or `375×812`.
- **Product detail (`/store/chestnut-body-wave-lace-wig`):** HTTP `200`, demo disclosure and images rendered, variant switching verified (`Rich Chestnut` / `18 in` `$380.00` → `22 in` `$410.00` → `Natural Black` / `26 in` `$440.00`), return breadcrumb navigated back to `/store`.
- **Cart drawer:** Added `Rich Chestnut · 22 in` (`Bag (1)`, `$410.00`), updated quantity to `2` (`Bag (2)`, `$820.00`), removed item (`Bag (0)`, empty state rendered).
- **Checkout (`/store/checkout`):** Required-field errors on empty submit; invalid email (`not-an-email`) rejected; valid demo submission created order `URJ-4QP9ACLQ` (`POST /api/store/orders` → `201`) and navigated to `/store/orders/URJ-4QP9ACLQ` (`PENDING_REVIEW`, `NOT_REQUESTED`, `USD 410.0000`, `contains_demo_items = true`, `country_code = GB`, demo no-payment notice). Verified directly in PostgreSQL: persisted in `uniquerosejay_test` (`orders: 2→3`, `totalStock: 192→191`, `1` order item, `1` history row); `uniquerosejay` unchanged (`orders: 0`, `carts: 1`, `cart_items: 1`, `totalStock: 199`).
- **Diagnostics:** `0` console errors, `0` HTTP `>= 400` responses (only `net::ERR_ABORTED` on cancelled Next.js `?_rsc=` prefetches during route transitions), `0` visually broken images. Because the browser sandbox disables `page.evaluate`, `naturalWidth` could not be read via JS; `ProductGallery.tsx` intentionally sets `alt=""` on decorative thumbnail `<Image>` elements.

### Quality checks (2026-12-18)

| Command | Exit code | Notes |
|---|---|---|
| `npm run check --workspace apps/server` | `0` | Passed |
| `npm run check --workspace apps/web` | `0` | Passed |
| `npm run lint --workspace apps/web` | `0` | No ESLint warnings or errors (`next lint` deprecation notice for Next.js 16) |
| `npm run build --workspace apps/server` | `0` | Passed |
| `npm run build --workspace apps/web` | `0` | Compiled & generated `11/11` pages |

### Outstanding issues / notes

- No Store Phase 3A blockers remain.
- `.env.example` contains placeholders only, with minor formatting quirks (`POSTGRES_PASSWORD = <placeholder>` spacing and trailing `#Postgres Setup` / bare `PORT` line).
- Real payments, email notifications, shipping/tax calculations, accounts/auth, admin dashboard, hotel/apartment booking workflows, and production photo/brand replacement remain future scope.

## Phase 3B — Centralized Administration Foundation & Premium Dashboard (2026-12-19)

- Implemented `0002_admin.sql`, `apps/server/src/admin/*` (`passwords`, `permissions`, `audit`, `schemas`, `auth`, `service`, `routes`, `provision` CLI), `apps/server/src/tests/admin.integration.ts`, `RootShell` layout isolation, Architectural Linen & Obsidian Tailwind tokens, and `/admin/{login,,store,hotels,apartments,users,settings}`.
- Automated tests against `uniquerosejay_test`:
  - `npm run test:admin --workspace apps/server`: **16/16 checks passed**, exit code `0`.
  - `npm run test:store --workspace apps/server` (regression): **26/26 checks passed**, exit code `0`.
- Live browser verification (`http://localhost:3010` → `http://localhost:4010` → `uniquerosejay_test`):
  - Signed-out `/admin` redirect to `/admin/login`, split Obsidian/Linen login UI, empty-form and wrong-password rejection (`401`).
  - Valid `super_admin` login, real PostgreSQL Store KPIs (`8` published products, `1` draft, `2` order requests, `192` stock units, `US$1,240.00` unpaid requested subtotal), honest Hotels/Apartments showcase-only status, refresh persistence, and audit trail entries.
  - All 7 routes (`/admin/login`, `/admin`, `/admin/store`, `/admin/hotels`, `/admin/apartments`, `/admin/users`, `/admin/settings`) verified.
  - Initial browser pass caught 3 UI issues (mobile horizontal table overflow at `375×812`, collapsed desktop sidebar staying `252px`, duplicated `<title>` suffix) plus cramped table wrapping; all fixed and re-verified (`67.99px` collapsed / `252px` expanded, `360.36px` body/main within `375px` with internal `overflow-x-auto` table scroll, clean `"Administration — Unique RoseJay Enterprises"` title).
  - Sign-out revoked the session server-side and subsequent `/admin` access redirected back to `/admin/login`.
  - Public `/store` remained intact (`8` published demo products, header, preview banner, Bag).
  - `0` console errors; mid-run `401` occurred after the system clock crossed the 12-hour session TTL (confirming session expiration).
- Documentation added: `docs/ADMINISTRATION.md`.
- Note: `0002_admin.sql` is applied and tested on `uniquerosejay_test`; `uniquerosejay` was not mutated in this pass.

## Phase 3C & Phase 3D — Store Operations & Hardening (verified 2026-12-23)

- Migrations `0003_store_ops.sql` and `0004_store_hardening.sql` applied on both `uniquerosejay` and `uniquerosejay_test` (`Applied: 4. Pending: 0.`). Both backups verified present outside the repo (`urj-pre-migration-20261218.dump` and `uniquerosejay-pre-0004-2026-12-20T05-10-16-060Z.dump`).
- Hardening fix applied during Phase 3D audit: `deleteManagedImageIfUnreferenced()` added in `apps/server/src/admin/storeOps.ts` so deleting or replacing a managed image never unlinks a file still referenced by another `product_images` row; covered by a new test in `storeHardening.integration.ts`.
- UI fixes applied during browser QA: Overview `Full log` link corrected from `/admin/users` to `/admin/audit`, and `/admin/audit` `apply()` now updates controlled `draft` state so dropdown/date filters stay synced with the URL.
- Automated suites against `uniquerosejay_test` (all exit `0`): `test:store` (**26/26**), `test:admin` (**16/16**), `test:store-ops` (**15/15**), `test:hardening` (**27/27**).
- Browser QA (`http://localhost:3020` → `http://localhost:4020` → `uniquerosejay_test`): verified login, `/admin/store`, `/admin/store/products/<id>` (`ProductImageManager`, Escape/focus restore), `/admin/store/inventory` (negative-stock UI guard, `StockHistoryPanel`), `/admin/store/orders` + cancelled order detail (`URJ-TXGN2VJD` stock restoration panel), `/admin/audit` (filters, pagination, redaction, before/after diff), mobile `375×812` zero horizontal overflow across all 4 routes, public `/store` regression (`8` demo products, `0` broken images), and logout. `0` console errors.
- Main DB `uniquerosejay` verified unchanged (`9` products, `47` variants, `199` total stock, `12` images, `0` orders, `0` stock adjustments, `1` admin user).
- Production image storage remains local disk (`MEDIA_STORAGE_DIR`), pending a deployment decision (persistent volume vs. object storage). See `docs/STORE_OPERATIONS.md`.
