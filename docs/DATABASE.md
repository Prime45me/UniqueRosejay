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

### Local PostgreSQL verification — 2026-12-18

- The PostgreSQL 18 Windows service is running and accepts connections on port `5001`; port `5432` refuses connections. The server configuration confirms port `5001`.
- The root `.env` initially used port `5432`. Phase 3A.1 changed only the port to `5001`, preserving the rest of the file. The configured database and login are `uniquerosejay` and `postgres`; those names have not been verified against the server.
- Backend environment precedence is process variables, then root `.env`, then optional `apps/server/.env` values not already set. No process/user/machine `DATABASE_URL` override, `.env.local`, or workspace `.env` was found. The configured connection string parses successfully; its password does not contain URL-reserved characters requiring encoding.
- The existing application pool was tested on port `5001` with a read-only query and received SQLSTATE `28P01`. Server logs alone cannot distinguish an incorrect password from a missing role; the user's successful `psql` login report below resolves this as an application password mismatch. The app has not authenticated successfully.
- The user reports successful `psql` authentication as `postgres` on this service and confirms `uniquerosejay` does not exist. Given that successful same-role login, the app's configured password is mismatched. It was not read or changed. No locally saved `psql` password is available in this session (`psql -w` reports no password supplied).
- After the reported local update, the root `.env` password still matches the checked-in sample, and the app's read-only identity query still returns `28P01`; the working `psql` password is not yet in the file loaded by the backend.
- The tracked `.env.example` and backend fallback connection target now use the verified local port `5001`; no credential defaults were changed.
- The installed PostgreSQL binary reports version `18.6`. No `DATABASE_URL`, `PGPASSWORD`, or `PGPASSFILE` process/user/machine override and no standard Windows `pgpass.conf` were found.
- No database was created: the verified `psql` password is not available in this tool session. The user must update the root `.env` locally with that password; do not send it through chat. Then re-run the app client's read-only `current_database()`, `current_user`, and `inet_server_port()` query before any database operations.
- Database inventory, roles and migration history were not accessible, and no backup, migration or seed was performed. Do not treat the local migration status as verified.
- The Store integration tests require `TEST_DATABASE_URL`; it is not configured. No Store API integration checks ran.
- The migration status command is intended to be read-only. When `schema_migrations` is absent, it now reports pending migrations without creating the history table.

## Migration 0001_store (applied in test; local status unverified)

Tables: `product_categories` (tree; groups are parents), `products` (`specifications` and `options` JSONB, `currency`, `base_price`, `is_published`, `is_demo`), `product_variants` (`option_values` JSONB, unique per product, `price_override`, `stock_quantity ≥ 0`), `product_images`, `carts` (token hash only), `cart_items` (unique per cart and variant, quantity 1–99), `fulfilment_methods` (configuration; no charges modelled), `orders` (reference, access-token hash, unique idempotency key, `PENDING_REVIEW` / `NOT_REQUESTED` defaults, nullable charges and tax, structured international address), `order_items` (name, SKU, option and price snapshots; `CHECK line_total = unit_price × quantity`), `order_status_history` (audit).

Money is `NUMERIC(19,4)` with `char(3)` currency. Every table has `updated_at` triggers where relevant. Deletes of ordered products or variants are restricted.

Demo data: `npm run db:seed:demo -w apps/server` (idempotent; every product `is_demo = true`; USD used only as a demonstration currency). Never run by `db:migrate`.
