# Centralized Administration (Phase 3B, extended through Phase 3E.2)

Unique RoseJay Enterprises (URJ) includes a protected, audited administration platform under `/admin` backed by `/api/admin` and PostgreSQL (`0002_admin.sql`).

## Architecture & Security Decisions

- **No public registration:** Administrator accounts cannot be self-registered through the web UI or a public API route.
- **Password hashing (`apps/server/src/admin/passwords.ts`):** Uses Node's built-in memory-hard `scrypt` (`N=16384`, `r=8`, `p=1`, 64-byte derived key, random 16-byte salt). Format: `$scrypt$N=...,r=...,p=...$<salt_b64url>$<derived_b64url>`. Constant-time comparison via `timingSafeEqual`. Unknown emails still verify against a precomputed dummy hash to equalize response timing.
- **Password strength policy:** Minimum 12 characters (max 128), requiring uppercase, lowercase, and numeric characters.
- **Sessions (`apps/server/src/admin/auth.ts`):** Opaque 256-bit random tokens (`newToken()`) stored strictly as SHA-256 hashes in `admin_sessions`. Delivered via an `HttpOnly`, `SameSite=Lax`, `Secure` (in production), `Path=/` cookie (`urj_admin_session`) with a 12-hour TTL. Logout revokes the row server-side (`revoked_at = now()`) and clears the cookie. Deactivating or suspending an account immediately revokes all active sessions.
- **CSRF & brute-force protection:** Reuses the existing `requireAllowedOrigin` Origin-allowlist middleware on all state-changing admin routes (`POST`/`PATCH`/`PUT`/`DELETE`). Since Phase 3D it also rejects any request the browser marks `Sec-Fetch-Site: cross-site`. This is paired with a dedicated login rate limiter (`12` attempts / 15 minutes per IP) and `Cache-Control: no-store`.
- **RBAC foundation (`apps/server/src/admin/permissions.ts`):** Route handlers check explicit capability permissions (`dashboard:read`, `store:read`, `store:manage`, `orders:read`, `orders:manage`, `hotels:read`, `apartments:read`, `admins:read`, `admins:manage`, `audit:read`, `settings:read`, `settings:manage`) mapped from roles rather than hardcoding role strings inside route logic.
- **Audit logging (`apps/server/src/admin/audit.ts`):** Append-only `admin_audit_logs` records sign-ins, failed sign-ins, sign-outs, provisioning, role changes, status changes and profile updates. Since Phase 3C/3D it also records Store operations: product and variant changes, image uploads, replacements, edits, reordering and removal, inventory adjustments, and order status changes with stock restoration.
  - **On write:** sensitive keys matching `password`, `secret`, `token`, `cookie`, `authorization` or `hash` are recursively stripped.
  - **On read (Phase 3D, `redactAuditMetadata`):** the API also redacts keys covering card or bank details and customer email, phone and address, so older entries never expose them either.
- **UI isolation:** `RootShell` isolates `/admin` and `/admin/*` from the public storefront header, footer, and cart drawer without relocating public routes.

## Database Schema (`apps/server/migrations/0002_admin.sql`)

Forward-only and purely additive (does not alter any `0001_store.sql` table):

- `admin_users` — UUID primary key, case-insensitive unique email index (`lower(email)`), `full_name`, `password_hash`, `role` (`admin` | `super_admin`), `status` (`active` | `inactive` | `suspended`), `last_login_at`, `password_changed_at`, timestamps (`set_updated_at()` trigger).
- `admin_sessions` — UUID primary key, `admin_id` FK (`ON DELETE CASCADE`), unique `token_hash`, `ip_address`, `user_agent`, `expires_at`, `last_seen_at`, `revoked_at`, `created_at`.
- `admin_audit_logs` — bigint identity PK, `actor_admin_id` FK (`ON DELETE SET NULL`), `actor_label`, `action`, `entity_type`, `entity_id`, `metadata` JSONB, `ip_address`, `created_at`.

## First Administrator Provisioning

No default admin account or hardcoded credential exists. After applying `0002_admin.sql`:

### Interactive (recommended — hidden password prompt & confirmation)

```powershell
npm run admin:provision --workspace apps/server -- --email you@your-domain.com --name "Your Full Name"
```

The CLI prompts for a hidden password, asks for confirmation, enforces the password strength rules, rejects duplicate emails case-insensitively, requires typing `YES` to confirm, and **forces the first administrator created in an empty `admin_users` table to `super_admin`**.

### Non-interactive (CI / automation)

Never pass passwords as CLI arguments (`--password` is explicitly rejected). Supply the password via `ADMIN_PROVISION_PASSWORD` or `--password-stdin` and include `--confirm`:

```powershell
$env:ADMIN_PROVISION_PASSWORD = "<strong-password>"
npm run admin:provision --workspace apps/server -- --email you@your-domain.com --name "Your Full Name" --confirm
Remove-Item Env:ADMIN_PROVISION_PASSWORD
```

## Roles & Permissions

The policy below is unchanged through Phase 3D. Per-administrator permission overrides are not implemented.

| Role | Permissions |
|---|---|
| `admin` | `dashboard:read`, `store:read`, `orders:read`, `hotels:read`, `apartments:read` |
| `super_admin` | All permissions, including `store:manage`, `orders:manage`, `admins:read`, `admins:manage`, `audit:read`, `settings:read`, `settings:manage` |

Guardrails:
- Self-demotion and self-deactivation are blocked.
- The last active `super_admin` cannot be demoted or deactivated.

## API Endpoints (`/api/admin`)

All endpoints return the standard URJ JSON envelope (`{ data, meta? }` / `{ error: { code, message, details? } }`).

| Method & Path | Auth / Permission | Purpose |
|---|---|---|
| `POST /api/admin/auth/login` | Public + Origin check + Login rate limit | Authenticate and set `urj_admin_session` cookie |
| `POST /api/admin/auth/logout` | Origin check | Revoke active session in DB and clear cookie |
| `GET /api/admin/auth/me` | Authenticated | Return active admin profile and permissions |
| `GET /api/admin/overview` | `dashboard:read` | Live PostgreSQL Store metrics, recent orders, catalogue snapshot, division status, and audit feed (if `audit:read`) |
| `GET /api/admin/store/summary` | `store:read` | Read-only Store products, orders, and fulfilment methods |
| `GET /api/admin/store/categories` | `store:read` | Active shoppable categories for product assignment |
| `GET /api/admin/store/categories/tree` | `store:read` | Full group and subcategory hierarchy, including inactive categories |
| `POST /api/admin/store/categories` | Origin check + `store:manage` | Create a top-level group or a subcategory under a top-level group |
| `PATCH /api/admin/store/categories/:id` | Origin check + `store:manage` | Edit category details or activate/deactivate it; product references are preserved |
| `PATCH /api/admin/store/categories/order` | Origin check + `store:manage` | Reorder all categories within one parent group |
| `GET /api/admin/users` | `admins:read` | List administrators with active session counts |
| `POST /api/admin/users` | Origin check + `admins:manage` | Provision additional administrator (`admin` or `super_admin`) |
| `PATCH /api/admin/users/:id` | Origin check + `admins:manage` | Update role, status, or full name (revokes sessions on deactivation) |
| `GET /api/admin/audit-logs` | `audit:read` | Paginated audit log. Filters: `q` (search), `actorId`, `action`, `entityType`, `entityId`, `from`/`to` (dates, inclusive), `limit` (≤ 100), `offset`. Returns `meta.total`. Each entry includes `actorName`/`actorRole` when the account still exists. |
| `GET /api/admin/audit-logs/facets` | `audit:read` | Actions and entity types that occur (with counts), and administrators who have entries. Used by the filter menus. |

Store operations endpoints (`/api/admin/store/*`) are documented in `docs/STORE_OPERATIONS.md`.

## Frontend Routes

| Route | Purpose |
|---|---|
| `/admin/login` | Architectural Linen & Obsidian split sign-in screen |
| `/admin` | Protected enterprise overview backed strictly by live PostgreSQL data |
| `/admin/store` | Store product catalogue with product creation and publication/archive controls |
| `/admin/store/categories` | Hierarchical category management, activation, and ordering (Super Administrator) |
| `/admin/enquiries`, `/admin/enquiries/[id]` | Customer enquiry inbox, status management, internal-only notes, status history and notification-outbox visibility. Ordinary admin accounts are read-only, which includes reading internal notes; super_admin manages enquiries. Access uses the `orders:read` and `orders:manage` permissions. |
| `/admin/hotels` | Honest showcase-only status placeholder |
| `/admin/apartments` | Honest showcase-only status placeholder |
| `/admin/store/products/[id]`, `/admin/store/inventory`, `/admin/store/orders`, `/admin/store/orders/[reference]` | Store operations: product details, specifications, selectable options, media, inventory and stock history, and order workflow. See `docs/STORE_OPERATIONS.md`. |
| `/admin/users` | Super Admin user management, provisioning modal, role/status confirmation dialogs, and the 25 most recent audit events (links to the full log) |
| `/admin/audit` | Super Admin audit log (Phase 3D): search; filters by administrator, action, entity and date; 25-per-page paging; before/after detail per event; shareable filter URLs. Users without `audit:read` see a restricted-access message, and the API returns `403`. |
| `/admin/settings` | Read-only security posture summary and active administrator permissions |

## Environment Variables

Existing environment variables are reused; no new mandatory variables were introduced:

- `DATABASE_URL` / `POSTGRES_PASSWORD` — PostgreSQL connection (port `5001` locally)
- `CORS_ORIGINS` — Allowed browser origins checked by both CORS and admin CSRF guards
- `API_ORIGIN` — Express API origin proxied by Next.js `/api/*` rewrites
- `NODE_ENV` — Enables `Secure` cookie flag in `production`

Optional variables:
- `MEDIA_STORAGE_DIR`: directory for uploaded product images (default `apps/server/storage/media`). See `docs/STORE_OPERATIONS.md` for the persistence and backup requirements.

Optional CLI-only variable:
- `ADMIN_PROVISION_PASSWORD` — Non-interactive password input for `npm run admin:provision`

## Testing

Always run integration tests against a dedicated `*_test` database (never `uniquerosejay`):

```powershell
# Admin integration suite (CLI provisioning, auth, RBAC, CSRF, revocation, audit hygiene)
$env:TEST_DATABASE_URL = "postgresql://postgres:<password>@localhost:5001/uniquerosejay_test"
npm run test:admin --workspace apps/server

# Store regression suite
npm run test:store --workspace apps/server

# Store operations (Phase 3C) and Store hardening (Phase 3D)
npm run test:store-ops --workspace apps/server
npm run test:hardening --workspace apps/server
```
