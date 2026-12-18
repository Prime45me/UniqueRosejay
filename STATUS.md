# Project Status

**Project:** Unique RoseJay Enterprises (URJ)  
**Current phase:** Phase 3A — PostgreSQL connectivity and Store integration (blocked on local database authentication and disposable test database setup)
**Next action:** Update the local root `.env` password to the value that authenticated through `psql` (do not share it), verify the app's read-only connection, then create/inspect the URJ and disposable test databases safely.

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
- Customer accounts or authentication
- Admin dashboard or final staff permission model
- Applying database migrations to the URJ database
- Payment processing, shipping, tax or foreign exchange

## Phase 2

Design integration is implemented; see `docs/INTEGRATION_PROGRESS.md`. The navigation and mobile-menu findings above are resolved for all linked routes. Backend and database were not changed.

## Phase 2 expansion

Phase 2A (architecture assessment) is complete: see `docs/PHASE_2A_ASSESSMENT.md`. Backend foundation fixes are in place (env loading, CORS allowlist, production secret guard, error envelope, migration runner). Blocked: the local database does not accept the `.env` credentials (PostgreSQL runs on port 5001).

## Phase 2B — Store

Implemented and tested against a disposable database: catalogue, product pages, cart, checkout (order requests, no payment) and confirmation. See `docs/INTEGRATION_PROGRESS.md`. Blocked for real use: the local URJ database credentials in `.env`.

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

- PostgreSQL 18 Windows service is running and accepting connections on port `5001`; port `5432` refuses connections.
- Initial diagnosis found the root `.env` pointed to port `5432`. Phase 3A.1 corrected only that port to `5001`; database name, username, password and all other `.env` bytes were preserved.
- The configured target is database `uniquerosejay` and login `postgres`; these are project configuration values, not independently queried identities. The project database client still fails with SQLSTATE `28P01` on port `5001`. Server logs alone do not distinguish a wrong password from an absent role; the user's independent `psql` login report below identifies the application password mismatch.
- User reports a successful `psql` login as `postgres` to the same local PostgreSQL service and confirms `uniquerosejay` is absent. Combined with the app's `28P01` for the same role/server, this identifies the app's configured password as mismatched; the password itself was neither read nor changed. The `psql` credential is not available in this tool session (`psql -w` reports no password supplied), so database creation and independent inventory verification are blocked.
- After the reported local update, the root `.env` still contains the same password value as the checked-in sample, and the app's read-only identity query still returns `28P01`. The working `psql` password is not yet reflected in the file the backend loads.
- Updated the tracked `.env.example` and backend fallback URL to use the verified local port `5001`; no credentials were changed.
- Verified PostgreSQL binary version `18.6`. The application still cannot authenticate because its configured password does not match the user's independently verified `psql` password. No usable `PGPASSWORD`, `DATABASE_URL` override, or PostgreSQL password file is available in this tool session.
- Backend precedence: process environment variables override dotenv values; the root `.env` loads before the optional `apps/server/.env`, and dotenv does not overwrite already-set values. No process, user or machine `DATABASE_URL` override, `.env.local`, or workspace `.env` was found. The configured URL parses successfully and its password contains no URL-reserved characters requiring encoding.
- Because database authentication is unavailable, existing database contents, roles, schema, and migration history could not be inspected or backed up. No migration or seed was run. The local `0001_store` migration state remains unverified.
- `TEST_DATABASE_URL` is not set. The integration test's safety guard refused to run; none of its 26 checks ran.
- Runtime: after the port correction, backend health returned HTTP 200 and `/api/store/categories` returned HTTP 500 due to SQLSTATE `28P01`. The earlier browser check showed the Store unavailable error state; product discovery, cart and checkout interactions remain unverified.
- The Store page again rendered its unavailable state in the browser with the corrected port; no product/cart/checkout flow could run.
- Fixed `db:status` so it does not create `schema_migrations` when the table is absent; the migration-status command is now read-only. Backend and frontend type checks, backend and frontend production builds, and frontend lint pass.
- Next: verify/create the intended login securely and provide valid local authentication without sharing secrets in chat; then verify database identity and existing data, make a backup, apply only reviewed pending migrations, and run the suite against a disposable database.
