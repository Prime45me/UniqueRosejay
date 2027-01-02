# Project Status

**Project:** Unique RoseJay Enterprises (URJ)  
**Current phase:** Production deployment readiness and website completion (the website-only version is live at https://www.uniquerosejay.com; the API, admin area and production database are not deployed). Both local databases have migrations `0001`–`0012`; `0005`–`0007` were applied to `uniquerosejay` on 2026-12-29 after a backup.
**Next action:** Choose hosting, collect the items in `docs/CLIENT_REQUIREMENTS.md`, then follow `docs/DEPLOYMENT.md`.

## Order emails with Resend (2027-01-01)

- Customers are emailed about order requests, payments and cancellations, and get a confirmation of a website enquiry; staff are emailed about website enquiries, new orders and payments that need checking. See "Order emails" in `docs/STORE_OPERATIONS.md`. No migration was needed.
- `mail.uniquerosejay.com` is verified in Resend. Nothing is sent until `RESEND_API_KEY` is set on the API.
- Guests are emailed about hotel and apartment requests and decisions, and staff about new requests.
- Administrators can reset a forgotten password with an emailed link (2027-01-02). Migration `0012_admin_password_resets.sql` was applied to both local databases and to Neon on 2027-01-02, after backups. See "Passwords" in `docs/ADMINISTRATION.md`.

## Image storage with Cloudinary (2027-01-01)

- URJ's real Cloudinary account works: upload, viewing after a restart, replacing and deleting were tested with the test database. Local development now stores new uploads in `urj/local`; images uploaded earlier stay on disk.
- Fixed: the account recompresses images by default, so a PNG came back as a JPEG. The API now asks for the original file.
- The test suites always use local storage or the stand-in, never the account in `.env`.

## GHS prices and the notification bell (2027-01-01)

- Every product in `uniquerosejay` is now priced in GHS. Only the currency changed: the amounts were not converted and URJ must check them. Orders already placed keep USD.
- The admin bell lists the 20 latest events (orders, payments, cancellations, hotel and apartment requests, enquiries), whether or not an email was sent. It checks every 30 seconds while the page is visible. Which events are new is remembered per browser.

## Online payment with Paystack (2026-12-31)

- Checkout takes payment through Paystack's own page once a test or live key is configured and a super administrator has set the delivery charge and tax in Settings. Until then, and for products not priced in the main currency, checkout sends an order request as before. See "Online payment" in `docs/STORE_OPERATIONS.md`.
- An order is marked paid only after the API has checked the transaction with Paystack. Unpaid orders are cancelled after an hour and their stock is restored.
- Migration `0011_payments.sql` was applied to `uniquerosejay` on 2026-12-31 after a backup, with placeholder amounts (delivery GHS 30, tax 0%) that URJ must replace. Only test mode has been used. The connected account accepts GHS and refuses USD. Refunds are made in the Paystack dashboard.

## Settings, currency and number fields (2026-12-31)

- Admin Settings now edits public contact details, reservation switches, main currency, low-stock level and the staff alert address, and shows your own sign-ins. See `docs/ADMINISTRATION.md`.
- New products suggest GHS. Existing products and orders keep their currency.
- Reservation forms have a number field with minus and plus buttons; enlargeable images use the standard hand pointer.
- Migration `0010_site_settings.sql` was applied to `uniquerosejay` on 2026-12-31 after a backup.

## Phase 4B: Apartments (2026-12-30)

- Added apartment listings and details, photographs marked as illustrative or genuine, reservation requests, and their administration. See `docs/APARTMENTS_OPERATIONS.md`. Hotels and Apartments share their request, photograph and administration code.
- No apartment is recorded, so the public page still shows its showcase and the occupancy statement. Reservation requests are closed by default (`APARTMENT_RESERVATIONS_ENABLED`).
- Migration `0009_apartments.sql` is applied to `uniquerosejay_test` and, since 2026-12-30, to `uniquerosejay` after a verified backup; existing records were identical before and after.
- The admin bell counts hotel requests and apartment requests separately.
- Not committed, merged or deployed.

## Phase 4A: Hotels (2026-12-30)

- Added hotel listings and details, accommodation categories, photographs marked as illustrative or genuine, reservation requests, and their administration. See `docs/HOTELS_OPERATIONS.md`.
- No hotel is recorded, so the public page still shows its representative showcase. Reservation requests are closed by default (`HOTEL_RESERVATIONS_ENABLED`).
- Migration `0008_hotels.sql` is applied to `uniquerosejay_test` and, since 2026-12-30, to `uniquerosejay` after a verified backup; existing records were identical before and after.
- The admin bell now counts new reservation requests and enquiries. No email or SMS is sent.
- Not merged or deployed.

## Phase 3E.8: readiness audit and corrections (2026-12-29)

- Corrected: a product cannot be published without an active variant; unknown Store addresses return 404; NUL characters return 400 instead of 500; invalid checkout attempts no longer use up the order limit; admin search boxes have labels and pages one main heading; fonts are stored in the project; missing product images show a neutral placeholder.
- Added `npm run db:cleanup` for expired baskets and administrator sessions. It is a dry run unless given `--apply`, and nothing runs it automatically.
- Added (2026-12-30): super admins can permanently delete a product that was never ordered. Products on past orders can only be archived. See `docs/STORE_OPERATIONS.md`.
- Still open: API hosting and its `TRUST_PROXY` setting, a strong production database password, and monitoring.
- Not merged or deployed.

## Customer basket and checkout (2026-12-29)

- Products offer **Add to basket** and **Buy now**. A basket page was added, and checkout and the order confirmation were improved. They use the existing cart, order service and admin area. See `docs/STORE_OPERATIONS.md`.
- No migration was added. Ordering is still closed by default (`STORE_ORDERS_ENABLED`), and no payment is taken.
- Implemented on `phase-2-design-integration`; not merged to `main` or deployed.

## Phase 3E.7: administrator operational experience (2026-12-29)

- The admin dashboard shows order stages, payment queues, stock warnings and recent Store activity; every figure opens the matching records. Orders and inventory have more filters, and a Reports page adds date-range summaries and CSV exports. See `docs/STORE_OPERATIONS.md`.
- No migration was added. The order detail page needs `0005`, applied to `uniquerosejay` on 2026-12-29.
- No revenue is reported, because no payment can be verified.
- Implemented on `phase-2-design-integration`; not merged to `main` or deployed.

## Phase 3E: admin security and currency validation (2026-12-27)

- Administrators can change their own password, a `super_admin` can reset another administrator's, and `npm run admin:recover` recovers a locked-out `super_admin` from the server. Every change signs the account out everywhere and is audited. See `docs/ADMINISTRATION.md`.
- Currency codes are checked against the current ISO 4217 list in the API, and in the database by `0007`, applied to `uniquerosejay` on 2026-12-29.
- No invalid currency remains in `uniquerosejay` (checked 2026-12-29); product `polo`, earlier stored as `GHC`, was corrected.
- Committed and merged to `main`; the API and admin area are not deployed.

## Production readiness (2026-12-23)

- Public pages, policy drafts, enquiry form, production configuration and deployment guide completed. Policies are drafts that still need client and legal review.
- Demonstration products are hidden and ordering is closed by default (`STORE_SHOW_DEMO_PRODUCTS`, `STORE_ORDERS_ENABLED`). The Store takes enquiries instead.
- Tests on `uniquerosejay_test`: Store 26, Admin 16, Store operations 20, Enquiries 7, Hardening 33, Production 9; 111 of 111 passed. Hardening first failed once with `ECONNRESET`; the test helper blocked its own process and was corrected.
- React error #418 fixed. Cause: a bug in the React version bundled with Next.js 15.5, triggered site-wide when page content was not ready as React started inside `<main>`. `components/layout/PageSlot.tsx` avoids it; see `docs/DEPLOYMENT.md`.
- Cloudinary image storage added (`MEDIA_PROVIDER=cloudinary`), tested against a local stand-in only. Default stays local disk; no existing image was moved.
- Migration checksums now ignore line endings, so a Linux checkout is not refused. `0005` and `0006` were rehearsed on the test database, then applied to `uniquerosejay` on 2026-12-29.
- Not checked in a browser: the open-ordering flow, the read-only `admin` account, image upload, and admin on tablet and mobile. The full browser check was not repeated after the #418 fix.

## Client-confirmed direction

- One main website with separate Store, Hotels and Apartments sections
- Centralized administration
- International operation
- Broad Store / E-commerce scope with extensible categories

## Completed

- Next.js and Express TypeScript workspace foundation
- PostgreSQL connection configuration and API health route
- Initial homepage/header scaffold
- Project documentation updated with questionnaire responses and unresolved decisions
- International architecture considerations documented
- Homepage and shared navigation updated for URJ's Store / Hotels / Apartments structure
- Next.js upgraded to `15.5.28`; Zod upgraded to `4.6.7`
- Frontend TypeScript configuration updated for ES2017 and Next.js development-generated types

## Phase 1 closeout verification

- Backend TypeScript check: passed after final configuration and dependency changes
- Frontend TypeScript check: passed after final `tsconfig.json` and dependency changes
- Backend production build: passed after final dependency changes
- Frontend production build: passed on Next.js `15.5.29`
- Dependency audit: 0 vulnerabilities (full tree and `--omit=dev`) after the scoped PostCSS override; Next.js 15.5.29 now resolves PostCSS `8.5.33`. `npm ls postcss` still reports a known override-validity error. See `docs/SECURITY_AUDIT.md`.
- API and homepage HTTP smoke tests were not rerun at the user's direction; earlier smoke checks had returned HTTP 200 before the recent changes.
- Initial Phase 1 navigation review found that only the homepage route existed; Phase 2 later implemented the Store, Hotels and Apartments routes. Accounts and administration remain outstanding.
- Initial responsive review flagged the lack of a mobile menu; the menu was added and verified during Phase 2 design integration.

## Not started

- Hotel reservations and apartment rental workflows
- Customer accounts or authentication (administrator authentication is now implemented in Phase 3B)
- Hotels and Apartments operational administration
- Per-administrator permission overrides (the role policy is fixed: see `docs/ADMINISTRATION.md`)
- Production media storage setup (the Cloudinary account is tested; production still needs its own folder)
- Payment processing, shipping, tax or foreign exchange

## Phase 2

Design integration is implemented; see `docs/INTEGRATION_PROGRESS.md`. The navigation and mobile-menu findings above are resolved for all linked routes. Backend and database were not changed.

## Phase 2 expansion

Phase 2A (architecture assessment) is complete: see `docs/PHASE_2A_ASSESSMENT.md`. Backend foundation fixes are in place (env loading, CORS allowlist, production secret guard, error envelope, migration runner). The earlier local database credential blocker is resolved; PostgreSQL 18.6 runs on port `5001`.

## Phase 2B — Store

Implemented and verified against the disposable `uniquerosejay_test` database: catalogue, product pages, cart, checkout (order requests, no payment) and confirmation. See `docs/INTEGRATION_PROGRESS.md`. Local PostgreSQL connectivity and migration `0001_store.sql` are now in place for both `uniquerosejay` and `uniquerosejay_test`.

## Phase 2C — Hotels

- Hotels showcase implemented and verified.

## Phase 2D — Apartments

- Apartments discovery listing with search, arrangement filters and sample-content disclosures
- Three illustrative residence profiles, detailed property pages and interactive photo galleries
- Enquiry preview is disabled and does not submit or store information
- Ten locally stored demonstration photos; sources and license details are recorded in `docs/ASSET_ATTRIBUTION.md`
- Property information, locations, features, terms and arrangement categories are explicitly illustrative or unverified. No live inventory, rates, availability, bookings or enquiries are enabled.
- Frontend TypeScript check and isolated production build passed. Browser checks covered search/filter behavior, gallery selection, image loading, disabled enquiry controls, unknown-slug 404 and small-screen overflow.
- Lint was not run: the repository has no ESLint configuration, and `next lint` prompts to create one. No lint configuration was added.

## Phase 2 — Hotels and Apartments presentation refinement

- Updated the Hotels and Apartments landing pages and homepage previews to lead with large photography, concise editorial introductions and property identity rather than dense specification tables.
- Reworked hotel and apartment property pages around gallery-led introductions, clearer section navigation, shorter content blocks and expandable secondary details.
- Preserved property-specific optional sections, apartment search and arrangement filters, gallery interactions, sample disclosures and disabled enquiry previews.
- Added one locally stored, license-checked Pexels kitchen photograph for the Garden Courtyard Residence example; attribution is recorded in `docs/ASSET_ATTRIBUTION.md`.
- No backend, database, reservation, rental or enquiry-submission functionality was added.
- Frontend TypeScript check and production build passed. Browser checks covered property navigation, gallery selection, apartment search/filter state, disabled enquiry forms, unknown-property 404s, image loading and no horizontal overflow at 375, 768, 1024 and 1440 px.
- The Store page returned HTTP 200 in the preview; its cart API returned HTTP 500 because the API server was not running. The Store code was not otherwise changed.
- Reference review: Kempinski and Blueground pages were accessible. Marriott returned HTTP 403 and The Signature site could not be retrieved, so those references could not be fully inspected.

## Validation — 2026-12-08

- Server and frontend TypeScript checks passed.
- Server and frontend production builds passed.
- Added the existing Next.js core-web-vitals ESLint configuration; the repository previously had no ESLint configuration.
- Lint is expected to run now with `npm run lint --workspace apps/web`.
- Browser smoke check confirmed `/store` is reachable, but the catalogue service returned an error because PostgreSQL refused connections on `localhost:5432`.
- The disposable `TEST_DATABASE_URL` integration suite was not rerun because no test database URL is configured in this session.

## Approval gate

Phase 2B (Store) awaits review. Hotels and Apartments presentation changes await review; Accounts and operational property workflows are not implemented.

## Phase 3A — PostgreSQL connectivity and Store integration (2026-12-18)

### Resolution and verified state

- **PostgreSQL service:** PostgreSQL `18.6` Windows service is running and accepting connections on port `5001` (`postgres` login). The earlier `28P01` authentication mismatch is resolved.
- **App database (`uniquerosejay`):** Exists and is reachable through the backend's `.env` configuration (`DATABASE_URL` + `POSTGRES_PASSWORD`). `npm run db:status --workspace apps/server` reports `Applied: 1. Pending: 0.` (`0001_store.sql`, applied `2026-12-18T04:03:41.138Z`). Demo catalogue data is seeded (`8` categories, `9` products including `1` unpublished draft, `47` variants, `12` images, `2` fulfilment methods, `1` cart with `1` item, `0` orders, total stock `199`).
- **Pre-migration backup:** Reported as created and verified prior to migration; no backup archive is stored inside the repository root or `Desktop` folder.
- **Disposable test database (`uniquerosejay_test`):** Exists on the same PostgreSQL instance with `0001_store.sql` and demo data applied. All live verification and browser checkout tests targeted `uniquerosejay_test` exclusively; `uniquerosejay` remained untouched (`0` orders, `1` cart, `1` cart item, total stock `199`).
- **Integration test suite:** Prior corrected run of `npm run test:store --workspace apps/server` against `uniquerosejay_test` exited with code `0` (`26/26` checks passed) and left no lingering backend listener. It was not re-run during the live verification pass because no application source code changed.
- **Live backend verification (`http://localhost:4010` → `uniquerosejay_test`):** `/api/health` (`200`), `/api/store/categories` (`200`, `2` groups / `6` leaf categories / `8` nodes), `/api/store/products` (`200`, `8` published demo products, `0` unpublished leaked), `/api/store/products/chestnut-body-wave-lace-wig` (`200`, `USD 380.0000–440.0000`, `9` variants, `2` images, `3` related), `/api/store/cart` (`200`, empty structure), unpublished slug (`404`), unknown slug (`404`), isolation cart probe (`POST` `201` / `DELETE` `200`, reflected only in `uniquerosejay_test`), and all `7` distinct product image URLs (`200`, `image/jpeg` via `http://localhost:3010`).
- **Live browser verification (`http://localhost:3010` → `http://localhost:4010` → `uniquerosejay_test`):** Passed across `/store` (8 products, category filters, null-image fallback on `Compact Ice Chest`, no overflow at `1280×800` and `375×812`), `/store/chestnut-body-wave-lace-wig` (variant switching `$380/$410/$440`, return breadcrumb), cart drawer (add qty `1`, update qty `2` → `$820.00`, remove → empty state), and checkout (`/store/checkout` required-field and invalid-email validation, demo order submission `URJ-4QP9ACLQ` → `/store/orders/URJ-4QP9ACLQ` with `PENDING_REVIEW`, `NOT_REQUESTED`, `USD 410.0000`, `contains_demo_items = true`, persisted only in `uniquerosejay_test`). `0` console errors, `0` HTTP `>= 400` responses, `0` visually broken images.
- **Quality checks (all exit `0`):** `npm run check --workspace apps/server`, `npm run check --workspace apps/web`, `npm run lint --workspace apps/web` (with Next.js 16 `next lint` deprecation notice), `npm run build --workspace apps/server`, `npm run build --workspace apps/web`.
- **Minor cleanup / notes:** `.env.example` contains placeholders only (no secrets), though it has spaces around `POSTGRES_PASSWORD = <placeholder>` and a trailing `#Postgres Setup` / bare `PORT` line.
- **Temporary test servers:** `4010` and `3010` were stopped after verification; pre-existing dev servers on `4000` and `3000` (and PostgreSQL on `5001`) were left untouched.
- **Remaining blockers:** None for Phase 3A Store verification. Future milestones (accounts/auth, admin dashboard, hotel reservations, apartment rentals, real payments/shipping/taxes, production asset replacement) are not started.

### Earlier diagnosis history (resolved)

- Initial diagnosis found PostgreSQL 18 on port `5001` while `.env` pointed to `5432` and had a mismatched password (`28P01`). The port, `.env.example`, backend fallback URL, read-only `db:status` behavior, and `TEST_DATABASE_URL` safety guard were corrected prior to resolving local authentication.

## Phase 3B — Centralized Administration Foundation & Premium Dashboard (2026-12-19)

- **Database migration (`apps/server/migrations/0002_admin.sql`):** Forward-only, additive schema adding `admin_users` (case-insensitive unique email, `scrypt` password hash, `admin`/`super_admin` roles, `active`/`inactive`/`suspended` status), `admin_sessions` (SHA-256 hashed opaque tokens, revocable), and `admin_audit_logs` (append-only, secret-sanitized metadata). Applied and verified on `uniquerosejay_test`; not yet applied to `uniquerosejay`.
- **Security & authentication (`apps/server/src/admin/*`):** Memory-hard `scrypt` password hashing (`N=16384,r=8,p=1`), timing-equalized dummy verification on unknown emails, `HttpOnly` / `SameSite=Lax` / `Secure` (production) 12-hour session cookies (`urj_admin_session`), server-side revocation on logout and deactivation, Origin-allowlist CSRF checks, brute-force login rate limiting (`12/15m`), RBAC capability mapping, and no public signup.
- **CLI provisioning:** `npm run admin:provision --workspace apps/server` (rejects `--password` CLI flag, enforces password strength and confirmation, prevents duplicates, forces the first admin to `super_admin`). See `docs/ADMINISTRATION.md`.
- **Backend API (`/api/admin`):** `/auth/login`, `/auth/logout`, `/auth/me`, `/overview`, `/store/summary`, `/users` (`GET`/`POST`), `/users/:id` (`PATCH`), `/audit-logs`.
- **Frontend (`/admin/*`):** Architectural Linen & Obsidian workspace isolated from public chrome via `RootShell`. Implemented `/admin/login`, `/admin` (real PostgreSQL Store metrics, recent order requests, division status, audit feed), `/admin/store` (read-only preview), `/admin/hotels` & `/admin/apartments` (honest showcase-only placeholders), `/admin/users` (`super_admin` provisioning, role/status management, audit log), and `/admin/settings` (read-only security posture & permissions).
- **Automated tests (`uniquerosejay_test`):** `test:admin` (`16/16` passed, exit `0`) and `test:store` regression (`26/26` passed, exit `0`).
- **Live browser verification (`http://localhost:3010` → `http://localhost:4010` → `uniquerosejay_test`):** Verified signed-out redirect, split login screen, empty/invalid login rejection (`401`), valid login, live metrics, refresh session persistence, sidebar collapse/expand (`252px` ↔ `68px`), all 7 admin routes, mobile drawer & zero horizontal page overflow at `375×812`, clean document `<title>`, logout session revocation, and public `/store` integrity. Zero console errors.
- **Quality checks:** Server typecheck, server build, web typecheck, web lint, and web build passed (exit `0`).
- **Remaining (at the time):** Applying `0002_admin.sql` to `uniquerosejay` has since been done (see migration status below).

## Migration status (verified 2026-12-20)

`uniquerosejay`: `Applied: 4. Pending: 0.` (`0001_store`, `0002_admin`, `0003_store_ops`, `0004_store_hardening`). `uniquerosejay_test`: all four applied. Details and the pre-`0004` backup are recorded in `docs/DATABASE.md`.

## Phase 3C — Store Operations (2026-12-19)

Store product, variant, image, inventory and order administration (`0003_store_ops.sql`: `products.archived_at`, `stock_adjustments`). Verified with `test:store-ops` (15/15), `test:store` (26/26) and `test:admin` (16/16) on `uniquerosejay_test`, plus browser checks. See `docs/STORE_OPERATIONS.md`.

## Phase 3D — Store Hardening & Operational Polish (2026-12-20)

- **Product media:** server-side upload (JPEG/PNG/WebP, signature-checked, 5 MB, dimension-checked). Atomic file writes; `503` on storage failure with no record change. Replace keeps the image's id; ordering, alt editing and deletion with shared-reference-checked file removal (files referenced by another product are preserved until the last row is removed). External and traversal image paths are rejected. Media is served same-origin with `nosniff` and a sandbox CSP. `npm run media:cleanup` (dry run by default) handles orphans.
- **Inventory:** idempotent adjustments (`requestId`, also safe under concurrent duplicates); `order_cancelled` is reserved for the order workflow; history filters (search, reason, administrator, dates) with paging.
- **Orders:** cancellation restores reserved stock by default, exactly once (row lock plus a database unique index). Opting out requires a note. Missing variants fail loudly. A stock-restoration panel shows what was restored.
- **Audit log UI** at `/admin/audit` (`super_admin` only): search, filters (now synced with controlled dropdown/date inputs), paging, before/after detail, read-side redaction. Overview `Full log` link points to `/admin/audit`.
- **Security:** `Sec-Fetch-Site: cross-site` mutations are rejected. Body-parser errors map to `413`/`400` instead of `500`. Resource-level checks are covered by tests.
- **Interface:** accessible dialogs (Escape, focus trap and restore, mobile bottom sheet), consistent success and error banners, dialogs that keep input on error.
- **Migration `0004_store_hardening.sql`:** additive. Applied to `uniquerosejay_test` first, then to `uniquerosejay` after a verified `pg_dump` backup (`C:\Users\user\urj-db-backups\uniquerosejay-pre-0004-2026-12-20T05-10-16-060Z.dump`); row counts remained identical (`9` products, `47` variants, `199` total stock, `12` images, `0` orders, `1` administrator).
- **Tests (`uniquerosejay_test`, 2026-12-23):** `test:store` (`26/26`), `test:admin` (`16/16`), `test:store-ops` (`15/15`), `test:hardening` (`27/27`, including shared-reference image deletion check) — all exit `0`. Desktop (`1280×800`) and mobile (`375×812`) browser checks passed with `0` console errors and `0` horizontal overflow.
