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

- PostgreSQL 18 service status is Running. `pg_isready` reports no response on port `5432` and accepts connections on port `5001`; PostgreSQL configuration confirms `port = 5001`.
- The root `.env` initially pointed to port `5432`. Phase 3A.1 changed only that port to `5001`; other bytes, including credentials, were preserved.
- The configured target names database `uniquerosejay` and login role `postgres`; neither was verified as an existing database/role. The URL parses successfully and the password has no URL-reserved characters requiring encoding.
- Backend precedence is process environment first, then root `.env`, then optional `apps/server/.env` values not already set. No process/user/machine `DATABASE_URL` override, root `.env.local`, or workspace `.env` was found.
- Retesting through the project's existing database pool on port `5001` returned SQLSTATE `28P01`. Server logs alone do not establish whether the role is absent or its password is incorrect. No authenticated read query succeeded.
- The user reports that `psql` successfully authenticated as `postgres` on this service and confirmed `uniquerosejay` is absent. Therefore the application `.env` password does not match the working `psql` password. The password was not read or changed. `psql -w` from this session has no saved password, so database creation and independent inventory verification cannot proceed.
- After the reported local update, the root `.env` password still matches the checked-in sample, and the project's read-only identity query still returns `28P01`; the verified `psql` password has not been applied to the loaded file.
- Updated `.env.example` and the backend fallback URL to use port `5001`; no credentials changed.
- Verified the installed PostgreSQL binary is version `18.6`. The application has no process/user/machine `DATABASE_URL`, `PGPASSWORD`, or `PGPASSFILE` override, and no standard Windows `pgpass.conf` was found.
- Existing database roles, databases, tables, and migration history could not be queried. No backup, migration, or seed was performed.
- `TEST_DATABASE_URL` is absent. Running the existing integration command stopped at its explicit disposable-database guard; all 26 checks remain unrun.
- Runtime smoke before the port correction: `/api/health` returned HTTP 200 and `/api/store/categories` returned HTTP 500 due to connection refusal. After correcting the port, health remained HTTP 200 and the Store API returned HTTP 500 due to SQLSTATE `28P01`. The earlier browser check showed the Store unavailable state; product discovery, cart and checkout interactions remain blocked.
- Updated the migration runner so `db:status` does not create the migration-history table when it is absent. Backend TypeScript check and production build pass.
- After configuration-default updates, backend/frontend type checks, backend/frontend production builds, and frontend lint passed. The browser Store page again rendered its unavailable error state while the API failed authentication.
