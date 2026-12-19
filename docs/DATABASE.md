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
- hotel_reservations
- apartments
- apartment_reservations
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

The schema is intentionally designed for expansion into international catalog and order workflows, real inventory, reservation status workflows and payment processing without forcing a rebuild. Store tables are defined by migration `0001_store`; accommodation, accounts and administration schemas are not implemented. A forward-only migration runner is in place (`npm run db:migrate -w apps/server`, files in `apps/server/migrations`). The proposed schema for the expansion is in `docs/PHASE_2A_ASSESSMENT.md` §7, pending review.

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

Demo data: `npm run db:seed:demo -w apps/server` (idempotent; every product `is_demo = true`; USD used only as a demonstration currency). Never run by `db:migrate`.

## Migration 0002_admin (applied in `uniquerosejay_test`; pending on `uniquerosejay`)

Purely additive and forward-only; does not alter any `0001_store` table. Reuses `set_updated_at()`.

Tables:
- `admin_users`: UUID PK, case-insensitive unique email index (`lower(email)`), `full_name`, `scrypt` `password_hash`, `role` (`admin` | `super_admin`), `status` (`active` | `inactive` | `suspended`), `last_login_at`, `password_changed_at`, timestamps.
- `admin_sessions`: UUID PK, `admin_id` FK (`ON DELETE CASCADE`), unique SHA-256 `token_hash`, `ip_address`, `user_agent`, `expires_at`, `last_seen_at`, `revoked_at`, `created_at`.
- `admin_audit_logs`: bigint identity PK, `actor_admin_id` FK (`ON DELETE SET NULL`), `actor_label`, `action`, `entity_type`, `entity_id`, `metadata` JSONB (secret keys stripped in application code), `ip_address`, `created_at`.

To apply to the local `uniquerosejay` database (when ready) and provision the first `super_admin`, run:
```powershell
npm run db:migrate --workspace apps/server
npm run admin:provision --workspace apps/server -- --email you@your-domain.com --name "Your Full Name"
```
See `docs/ADMINISTRATION.md` for full security, role, and testing details.
