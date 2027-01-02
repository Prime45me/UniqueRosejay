# Database

The project is configured around PostgreSQL and a modular schema that supports the MVP domains.

## Core entities

- users
- admins
- products
- product_categories
- product_variations
- carts
- cart_items
- orders
- order_items
- hotels
- hotel_room_types
- hotel_images
- hotel_reservations
- hotel_reservation_status_history
- apartments
- apartment_images
- apartment_reservations
- apartment_reservation_status_history
- payments

## Design principles

- Use UUID primary keys for future portability and safe record references
- Add foreign key relationships for all transactional child records
- Add indexes for listing, filtering and status queries
- Keep reservation and payment data separate from customer identity data
- Plan for availability validation, double-booking prevention and inventory checks
- Represent monetary values with PostgreSQL `NUMERIC` and store an explicit ISO 4217 currency code alongside each amount; do not use floating-point values or infer a currency from a symbol, locale or deployment location
- Preserve currency precision and record the currency used for each order, property rate and payment; currency conversion and settlement rules remain undecided
- Store country identifiers with standard country codes, while keeping country-specific validation configurable
- Model addresses with extensible structured fields for address lines, locality, administrative area, postal code and country; do not require one country's address shape globally
- Keep shipping destinations, serviceability and methods in configurable data rather than hardcoding one country, carrier, zone or delivery option
- Keep payment-provider details separate from order data behind a future integration boundary; no provider, method, settlement currency or international payment flow is selected or implemented
- Do not encode unresolved tax, customs, foreign-exchange, shipping coverage or local regulatory rules into the schema as if approved

## Future work

The schema is intentionally designed for expansion into international catalog and order workflows, real inventory, reservation status workflows and payment processing without forcing a rebuild. Store tables are defined by migration `0001_store`, administration by `0002_admin`, Store operations by `0003_store_ops` and Store hardening by `0004_store_hardening`; accommodation and customer-account schemas are not implemented. A forward-only migration runner is in place (`npm run db:migrate -w apps/server`, files in `apps/server/migrations`). The proposed schema for the expansion is in `docs/PHASE_2A_ASSESSMENT.md` §7, pending review.

### Local PostgreSQL configuration and verification — 2026-12-18

- **Server:** PostgreSQL `18.6` Windows service (`x86_64-windows`), listening on port `5001` (not `5432`).
- **Databases:**
  - App database: `uniquerosejay` (login role `postgres`, verified via read-only `current_database()`, `current_user`, `inet_server_port()`).
  - Disposable test database: `uniquerosejay_test` (same PostgreSQL instance and login role; isolated from `uniquerosejay`).
- **Environment variable handling (`apps/server/src/config/env.ts`):**
  - Precedence: process environment variables first, then root `.env`, then optional `apps/server/.env` (dotenv does not overwrite already-set values).
  - `DATABASE_URL` defaults to `postgresql://postgres@localhost:5001/uniquerosejay` when unset.
  - `POSTGRES_PASSWORD`, when provided, is assigned via `URL.password` (automatically URL-encoding special characters) onto the parsed `DATABASE_URL`. An explicit process-level `DATABASE_URL` takes precedence over a `POSTGRES_PASSWORD` loaded from dotenv unless `POSTGRES_PASSWORD` is also provided at the process level.
  - Never commit `.env` or print credentials/complete connection strings. `.env.example` holds placeholders only (note: minor formatting quirk — spaces around `POSTGRES_PASSWORD = <placeholder>` and trailing `#Postgres Setup` / bare `PORT` line).
- **Migration status:** `npm run db:status --workspace apps/server` is read-only (does not create `schema_migrations` when absent) and reports `Applied: 1. Pending: 0.` on `uniquerosejay` (`0001_store.sql`, applied `2026-12-18T04:03:41.138Z`, checksum `307956ce9dc1f3274d92fb8492e82dce6d10a392cc58891d7506afe34a871d4e`). `uniquerosejay_test` also has `0001_store.sql` applied.
- **Seeded demo data:** `uniquerosejay` holds `8` categories, `9` products (`8` published, `1` unpublished draft `unpublished-draft-product`), `47` variants, `12` images, `2` fulfilment methods, `1` cart / `1` item, `0` orders, total stock `199`. All live verification and browser checkout flows used `uniquerosejay_test` only; `uniquerosejay` remained untouched.
- **Backup status:** A pre-migration backup was reported as created and verified prior to migration execution. No backup file is stored inside the repository root or `Desktop` folder; keep backup archives outside Git and free of public exposure.
- **Safe integration testing:** `apps/server/src/tests/store.integration.ts` refuses to run unless `TEST_DATABASE_URL` is explicitly set to a dedicated `*_test` PostgreSQL database (never `postgres`, `template0`, `template1`, `uniquerosejay`, or the same host/port/database as `DATABASE_URL`). Set `TEST_DATABASE_URL` in your shell pointing to `uniquerosejay_test` (using your local password without printing or committing it) and run:
  ```powershell
  npm run test:store --workspace apps/server
  ```
  The test suite is destructive for `uniquerosejay_test`'s store data (migrates, reseeds demo data, creates test orders) and shuts down its spawned server listener on exit. Prior corrected run reported `26/26` checks passed with exit code `0`.

## Migration 0001_store (applied to `uniquerosejay` and `uniquerosejay_test`)

Tables: `product_categories` (tree; groups are parents), `products` (`specifications` and `options` JSONB, `currency`, `base_price`, `is_published`, `is_demo`), `product_variants` (`option_values` JSONB, unique per product, `price_override`, `stock_quantity ≥ 0`), `product_images`, `carts` (token hash only), `cart_items` (unique per cart and variant, quantity 1–99), `fulfilment_methods` (configuration; no charges modelled), `orders` (reference, access-token hash, unique idempotency key, `PENDING_REVIEW` / `NOT_REQUESTED` defaults, nullable charges and tax, structured international address), `order_items` (name, SKU, option and price snapshots; `CHECK line_total = unit_price × quantity`), `order_status_history` (audit).

Money is `NUMERIC(19,4)` with `char(3)` currency. Every table has `updated_at` triggers where relevant. Deletes of ordered products or variants are restricted.

Store categories only (safe for production, adds missing rows): `npm run db:seed:categories -w apps/server`.

Demo data (refused when `NODE_ENV=production`): `npm run db:seed:demo -w apps/server` (idempotent; every product `is_demo = true`; prices in GHS). Never run by `db:migrate`.

## Migration 0002_admin (applied to `uniquerosejay` and `uniquerosejay_test`)

Purely additive and forward-only; does not alter any `0001_store` table. Reuses `set_updated_at()`.

Tables:
- `admin_users`: UUID PK, case-insensitive unique email index (`lower(email)`), `full_name`, `scrypt` `password_hash`, `role` (`admin` | `super_admin`), `status` (`active` | `inactive` | `suspended`), `last_login_at`, `password_changed_at`, timestamps.
- `admin_sessions`: UUID PK, `admin_id` FK (`ON DELETE CASCADE`), unique SHA-256 `token_hash`, `ip_address`, `user_agent`, `expires_at`, `last_seen_at`, `revoked_at`, `created_at`.
- `admin_audit_logs`: bigint identity PK, `actor_admin_id` FK (`ON DELETE SET NULL`), `actor_label`, `action`, `entity_type`, `entity_id`, `metadata` JSONB (secret keys stripped in application code), `ip_address`, `created_at`.

To provision a `super_admin` after migrating a fresh database, run:
```powershell
npm run db:migrate --workspace apps/server
npm run admin:provision --workspace apps/server -- --email you@your-domain.com --name "Your Full Name"
```
See `docs/ADMINISTRATION.md` for full security, role, and testing details.

## Current migration status (verified 2026-12-29)

Both databases have migrations `0001`–`0009`. `0008` and `0009` were applied to `uniquerosejay` on 2026-12-30 and `0005`–`0007` were applied to `uniquerosejay` on 2026-12-29, after a `pg_dump` backup; existing records were identical before and after.

| Migration | `uniquerosejay` | `uniquerosejay_test` |
|---|---|---|
| `0001_store.sql` | applied 2026-12-18 | applied |
| `0002_admin.sql` | applied | applied |
| `0003_store_ops.sql` | applied 2026-12-19 | applied |
| `0004_store_hardening.sql` | applied 2026-12-20 (Phase 3D) | applied |
| `0005_order_fulfilment.sql` | applied 2026-12-29 | applied on test database for Phase 3E.5 |
| `0006_customer_enquiries.sql` | applied 2026-12-29 | applied on test database for Phase 3E.6 |
| `0007_iso_currencies.sql` | applied 2026-12-29 | applied on test database for Phase 3E |

Before `0004` was applied to `uniquerosejay`, a custom-format `pg_dump` backup was taken outside the repository and Desktop (`C:\Users\user\urj-db-backups\uniquerosejay-pre-0004-*.dump`) and verified with `pg_restore --list` (data for all 15 tables). Row counts were identical before and after the migration (9 products, 47 variants, total stock 199, 12 images, 0 orders, 1 administrator).

## Migration 0003_store_ops (Phase 3C)

Additive only.
- `products.archived_at timestamptz` (NULL = active). Partial index `products_not_archived_idx (is_published, sort_order) WHERE archived_at IS NULL`. Public Store queries exclude archived products.
- `stock_adjustments`: append-only inventory history. Columns: bigint identity PK, `variant_id` and `product_id` FKs (`ON DELETE RESTRICT`), `previous_quantity` / `new_quantity` (both `>= 0`), `delta` with `CHECK (new_quantity = previous_quantity + delta)`, `reason` (1–80 chars), `note` (≤ 500), `actor_admin_id` (`ON DELETE SET NULL`), `actor_label`, `created_at`. Indexes on `(variant_id, created_at DESC)`, `(product_id, created_at DESC)`, `(created_at DESC)`.

## Migration 0004_store_hardening (Phase 3D)

Additive only: new nullable columns and indexes. No existing row is changed.
- `stock_adjustments.request_id uuid`, with partial unique index `stock_adjustments_request_id_key` (`WHERE request_id IS NOT NULL`). This is the idempotency key for manual adjustments.
- `stock_adjustments.order_id uuid REFERENCES orders (id) ON DELETE RESTRICT`, with partial unique index `stock_adjustments_order_restock_key (order_id, variant_id) WHERE order_id IS NOT NULL AND reason = 'order_cancelled'`. The database itself guarantees that a cancelled order restores each variant at most once. The restrict rule means orders with restock history cannot be hard-deleted.
- Filter indexes: `stock_adjustments_reason_idx (reason, created_at DESC)`, `stock_adjustments_actor_idx (actor_admin_id, created_at DESC)`, `admin_audit_logs_action_idx (action, created_at DESC)`.

Uploaded product images are files on the API server's disk (`MEDIA_STORAGE_DIR`), referenced from `product_images.src`. **Database backups do not include them.** See `docs/STORE_OPERATIONS.md`.

## Migration 0005_order_fulfilment (Phase 3E.5)

Additive fulfilment-preparation schema only. Validated on `uniquerosejay_test`, then applied to `uniquerosejay` on 2026-12-29.
- `orders.internal_fulfilment_note`: optional internal text, maximum 2000 characters.
- `orders.handover_status`, `handover_at`, `handover_recorded_by_admin_id`, and `handover_recorded_by_label`: one-time handover preparation metadata.
- `order_fulfilment_history`: append-only internal note and handover activity, with actor attribution.
- A partial unique index prevents more than one handover activity row per order.
- Existing orders default to `handover_status = 'NOT_RECORDED'`; no lifecycle status or stock behaviour changes.

## Migration 0006_customer_enquiries (Phase 3E.6)

Additive customer-contact schema only. Validated on `uniquerosejay_test`, then applied to `uniquerosejay` on 2026-12-29.
- `customer_enquiries`: persistent public submissions, status and internal administrative notes.
- `customer_enquiry_status_history`: append-only status and actor attribution.
- `notification_outbox`: provider-independent event log with `PENDING`, `NOT_CONFIGURED`, `SENT` and `FAILED` states. Order emails are sent from it; other events are only recorded.
- Indexes support status/date, email and event lookups.
- Existing orders, products, inventory and fulfilment records are unchanged.

## Migration 0007_iso_currencies (Phase 3E)

Additive only. Validated on `uniquerosejay_test`, then applied to `uniquerosejay` on 2026-12-29.
- `currencies`: the 155 current ISO 4217 national and regional codes, identical to `apps/server/src/lib/currency.ts` (a test compares them).
- Foreign keys from `products.currency`, `orders.currency` and `order_items.currency`, created `NOT VALID`. New rows and currency changes are checked. Existing rows are not read, changed or rejected, and an existing row with an old invalid code can still be edited or archived while its currency stays the same.
- The API enforces the same rule without this migration, so `0007` is a second line of defence rather than a prerequisite.

Find invalid stored codes (read-only; needs `0007`):

```sql
SELECT 'products' AS source, id::text, currency FROM products WHERE currency NOT IN (SELECT code FROM currencies)
UNION ALL SELECT 'orders', id::text, currency FROM orders WHERE currency NOT IN (SELECT code FROM currencies)
UNION ALL SELECT 'order_items', id::text, currency FROM order_items WHERE currency NOT IN (SELECT code FROM currencies);
```

No product in `uniquerosejay` has an invalid currency, and there are no orders (checked 2026-12-29). Product `polo`, reported on 2026-12-27 with currency `GHC`, was changed to `USD` and then, with every other product, to `GHS` on 2027-01-01. A later migration can now run `VALIDATE CONSTRAINT`.

## Settings (migration `0010_site_settings.sql`)

`site_settings` holds exactly one row. Contact details start as `NULL` and are not shown. `hotel_reservations_open` and `apartment_reservations_open` start as `NULL`, which means the server configuration decides. Applied to both local databases.

## Payments (migration `0011_payments.sql`)

- `site_settings` gains `delivery_charge` and `tax_percent`. Both start as `NULL`, which keeps online payment closed.
- `payments` has one row per attempt: our reference, amount, currency, status, channel and whether it was a test. At most one attempt per order is `PENDING`. No card or mobile money details are stored.
- Applied to both local databases.

## Password reset links (migration `0012_admin_password_resets.sql`)

- `admin_password_resets` has one row per emailed link: the account, a SHA-256 hash of the link's token, and when it was made and expires. A link counts only while it has not expired and is newer than `admin_users.password_changed_at`.
- It only creates one table and needs `0002`. Until it is applied, everything else works but no reset link is sent, so apply it before starting a build that has "Forgot your password?". Applied to both local databases and to Neon on 2027-01-02, after backups.

## Hotels (migration `0008_hotels.sql`)

- `hotels` has `hotel_room_types` and `hotel_images`; `hotel_reservations` has `hotel_reservation_status_history`. All foreign keys restrict deletion.
- A composite foreign key keeps a request's category within its hotel. Requests also store the hotel and category names the guest saw.
- `hotel_reservations` refuses check-out on or before check-in, repeated idempotency keys and a second open request for the same stay and email.
- There is no price, deposit, room-count or availability column, because URJ has not supplied those rules.

## Apartments (migration `0009_apartments.sql`)

- `apartments` has `apartment_images`; `apartment_reservations` has `apartment_reservation_status_history`. All foreign keys restrict deletion, except that removing an administrator keeps the history entry without the link.
- A detail that URJ has not verified is `NULL`. A published apartment must have a location, summary and description.
- `apartment_reservations` refuses check-out on or before check-in, repeated idempotency keys and a second open request for the same apartment, dates and email. It stores the apartment name the guest saw.
- Notifications, audit entries and administrators use the existing shared tables. There is no price, deposit or availability column.
- **Applying:** it only creates four tables with their indexes and triggers. It needs `0001` (`set_updated_at`) and `0002` (`admin_users`), and locks no table that holds data beyond the brief lock a foreign key to `admin_users` takes. Back up first.
- **Going back:** start the previous build; it ignores the new tables. Until the migration is applied, the new build also runs without it. If the tables must go, first export any requests, then drop them in this order: `apartment_reservation_status_history`, `apartment_reservations`, `apartment_images`, `apartments`, and delete the `0009` row from the migration record. Dropping them loses every apartment and request.
