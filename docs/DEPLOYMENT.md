# Deployment

How to run URJ in production. The website is live at https://www.uniquerosejay.com in website-only mode, on Vercel; every push to `main` deploys it. The API, admin area and production database are not deployed: their hosting is still a client decision (see `docs/CLIENT_REQUIREMENTS.md`).

## Website only (no API)

The website can be published on its own before the API and database are hosted. Set `FRONTEND_ONLY=true` for the build; `API_ORIGIN` is then not needed. The Store shows its local sections (`apps/web/lib/store/collections.ts`), the basket and checkout are off, and `/admin` redirects to the home page.

### Deploy from GitHub to Vercel

1. Push the branch to GitHub.
2. In Vercel, choose Add New > Project and import `UniqueRosejay`.
3. Set Root Directory to `apps/web`. Leave the framework (Next.js) and the build commands as detected.
4. Add the environment variables below, then deploy.
5. Vercel uses `main` as the production branch. Either merge into `main`, or change the production branch in the project's settings. Other branches get preview addresses.

| Variable | Value |
|---|---|
| `FRONTEND_ONLY` | `true` |

The EmailJS values are already in `apps/web/.env.production`; a variable set in Vercel overrides that file. All of these are read at build time, so redeploy after changing any of them. When the API is live, remove `FRONTEND_ONLY`, set `API_ORIGIN` and redeploy; enquiries then go to the admin inbox instead of EmailJS.

### Enquiries by email (EmailJS)

The service ID, template ID and public key of the URJ EmailJS account are in `apps/web/.env.production`. They are visible in the browser by design; never add the private key. Without all three, the form says that enquiries open soon.

Template settings in EmailJS (Email Templates):

| Field | Value |
|---|---|
| Subject | `{{subject}}` |
| Content | paste `docs/emailjs-enquiry-template.html` in the code editor |
| To Email | the URJ mailbox, typed in full |
| From Name | `URJ Website` |
| Reply To | `{{email}}` |

The website sends `{{name}}`, `{{email}}`, `{{phone}}`, `{{category}}`, `{{message}}` and `{{subject}}`. Do not make To Email a placeholder: anyone could then send mail from the account to any address.

## Recommended architecture

One long-running host or container platform, a managed PostgreSQL database, and Cloudinary (or a persistent volume) for product images.

```text
Visitor ──HTTPS──> Reverse proxy (TLS) ──> Next.js :3000 ──/api/*──> Express :4000 ──> PostgreSQL (managed, private)
                                                                        └──> Cloudinary, or a persistent volume
```

- **Only the reverse proxy is public.** Ports 3000 and 4000 must not be reachable from the internet. Browsers use the website's own `/api/*` path, so cookies stay first-party.
- **Why one API instance:** rate limits are kept in the API process. Local image storage also needs a disk that survives redeploys; Cloudinary does not.
- **Splitting the services** (for example Next.js on a serverless platform and Express elsewhere) also works, but the API still needs one long-running instance, the API must accept traffic only from the website, and `TRUST_PROXY` must list the website's outgoing addresses. If those addresses change, per-visitor limits cannot be relied on.
- **Not suitable as built:** running Express on ephemeral or serverless compute, or on several instances. That first needs a shared rate-limit store, and Cloudinary for images.

### Uploaded images

Two storage options are built in. Neither has been tried on a production host yet; Cloudinary has been tested with the real account.

| | Cloudinary (recommended) | Persistent volume |
|---|---|---|
| Set | `MEDIA_PROVIDER=cloudinary` and the `CLOUDINARY_*` variables | `MEDIA_STORAGE_DIR` on a persistent disk |
| Survives a redeploy | Yes, files are not on the server | Only if the volume is really persistent |
| Backup | Separate from the database; arrange it in Cloudinary | Back the folder up with the database |
| Needs from URJ | A Cloudinary account | Nothing |

- **Image addresses do not change.** Both options use `/api/media/products/<uuid>.<ext>`. The API fetches the file from Cloudinary and serves it, so no database rows, page code or security policy change, and the key and secret stay on the API server.
- **Existing files stay where they are.** The API looks on its own disk first, then in Cloudinary. Nothing is moved or deleted by switching. If uploaded files already exist, keep their folder in place, or have a copy to Cloudinary planned and approved separately. Site photographs under `/images/` are part of the website and are not affected.
- **Switching back** to `local` hides images that exist only in Cloudinary until the setting is restored.
- **Account setup:** use a separate Cloudinary environment for URJ. Do not add a default upload preset that renames or converts files; the API rejects such uploads. Files are stored under `CLOUDINARY_FOLDER` with random names and can be opened by anyone who has the Cloudinary address.
- **Original files:** the API asks Cloudinary for the unchanged file (`fl_original`). Accounts that optimise by default otherwise return a recompressed file, sometimes in another format.
- **One folder per database:** give each copy of the site its own `CLOUDINARY_FOLDER` (local development uses `urj/local`). `media:cleanup --apply` removes files its own database does not use, so a shared folder would lose the other site's images.
- **Tested** with URJ's real account on 2027-01-01 from a local API and the test database: upload (JPEG, WebP, PNG), viewing after a restart, replacing and deleting. Not yet tried from a production host; do the image check in the verification checklist before launch.

## Environment checklist

Set these in the host's secret/configuration store. Do not upload `.env`.

| Variable | Used by | Production value | Behaviour if wrong |
|---|---|---|---|
| `NODE_ENV` | both | `production` | Secure cookies and production checks are off |
| `DATABASE_URL` | API | PostgreSQL URL; add the provider's TLS option | API refuses to start if missing |
| `POSTGRES_PASSWORD` | API | Only if the password is not in the URL | Database login fails |
| `CORS_ORIGINS` | API | `https://` website origin(s), no trailing slash | API refuses to start if missing, not https, or malformed; forms and admin sign-in return 403 if it is the wrong site |
| `PORT` | API | Internal port, for example `4000` | — |
| `TRUST_PROXY` | API | `loopback` on one host; otherwise the website/proxy addresses | Visitors share one rate limit, or can avoid it |
| `MEDIA_PROVIDER` | API | `cloudinary`, or `local` with a persistent volume | API refuses to start if misspelled |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | API | From the Cloudinary console. The secret is a password | API refuses to start if one is missing while `MEDIA_PROVIDER=cloudinary`; wrong values make uploads return 503 |
| `CLOUDINARY_FOLDER` | API | Optional; default `urj/products`. Do not change it once images exist | Existing Cloudinary images are not found |
| `MEDIA_STORAGE_DIR` | API | Only for `local`: absolute path on a persistent volume | API logs a warning; images may be lost on redeploy |
| `STORE_SHOW_DEMO_PRODUCTS` | API | unset or `false` | API refuses to start if `true` |
| `STORE_ORDERS_ENABLED` | API | `false` until URJ approves ordering | `true` opens the basket and order requests |
| `PAYSTACK_SECRET_KEY` | API | Secret key from Paystack; `sk_live_` only when URJ is ready to take real money | Unset: checkout sends order requests. A test key in production logs a warning, because orders can be marked paid without real money. A live key outside production stops the API |
| `RESEND_API_KEY` | API | Resend key for order emails: **Sending access** only, limited to the sending domain | Unset: no email is sent |
| `EMAIL_FROM` | API | Sender, for example `Unique RoseJay <orders@mail.uniquerosejay.com>` (the default). The domain must be verified in Resend | Emails are refused if the domain is not verified |
| `PAYMENT_HOLD_MINUTES` | API | Optional; default `60` (15–1440) | How long an unpaid order keeps its stock |
| `HOTEL_RESERVATIONS_ENABLED` | API | `false` until URJ approves its reservation rules | `true` opens hotel reservation requests for published hotels. Once a switch in Settings has been used, the switch decides instead |
| `APARTMENT_RESERVATIONS_ENABLED` | API | `false` until URJ approves its arrangements and occupancy changes | `true` opens reservation requests for published apartments and removes the occupancy statement from the Apartments page. Once a switch in Settings has been used, the switch decides instead |
| `API_ORIGIN` | website, **build and start** | Internal API origin, for example `http://127.0.0.1:4000` | Build and start fail if missing |
| `NEXT_PUBLIC_SITE_URL` | website, build | Public `https://` origin | No sitemap, canonical base or share image |
| `NEXT_PUBLIC_DISPLAY_LOCALE` | website, build | Optional, for example `en-GB` | Neutral English formatting |

`NEXT_PUBLIC_*` values are visible to every visitor: never put a secret in one. `JWT_SECRET`, `NEXT_PUBLIC_API_URL` and `NEXT_PUBLIC_APP_NAME` are no longer used and can be removed.

## First deployment

Run from the repository root with Node.js 22 or later. Steps marked **approval** change a database and need URJ's explicit go-ahead.

1. **Prepare.** Create the PostgreSQL database, the Cloudinary account (or persistent volume) and the domain. Set the variables above.
2. **Back up** the database if it already holds data, and check the backup can be listed or restored.
   ```bash
   pg_dump --format=custom --file=urj-before-deploy.dump "$DATABASE_URL"
   pg_restore --list urj-before-deploy.dump
   ```
3. **Install and build.** Installing needs internet access and the development packages. Building does not contact Google: the fonts are in `apps/web/app/fonts`.
   ```bash
   npm ci --include=dev
   npm run build --workspace apps/server
   npm run build --workspace apps/web
   ```
   Development packages may be removed afterwards with `npm prune --omit=dev`; everything below runs from compiled files.
4. **Check migrations** (read-only).
   ```bash
   npm run db:status:prod --workspace apps/server
   ```
5. **Apply migrations** — **approval**. Forward-only and additive; each file runs in its own transaction.
   ```bash
   npm run db:migrate:prod --workspace apps/server
   ```
6. **Create the Store categories** in a new database — **approval**. Adds only missing categories; no products, prices or stock.
   ```bash
   npm run db:seed:categories:prod --workspace apps/server
   ```
7. **Create the first administrator** — **approval**. Asks for the password without showing it. The first account is always a `super_admin`.
   ```bash
   npm run admin:provision:prod --workspace apps/server -- --email name@company.example --name "Full Name"
   ```
8. **Start** both services under a process manager that restarts them and sends `SIGTERM` to stop.
   ```bash
   npm run start --workspace apps/server
   npm run start --workspace apps/web -- -p 3000 -H 127.0.0.1
   ```
9. **Reverse proxy.** Terminate TLS, redirect HTTP to HTTPS, forward to Next.js, set `Host` and append to `X-Forwarded-For`. Allow request bodies of at least 6 MB (product images are up to 5 MB). Block `/api/health/ready` publicly if you prefer; it returns only a status word.
10. **Verify** with the checklist below.

Never run `db:seed:demo` or any `test:*` script against production. The demo seed refuses when `NODE_ENV=production`, and the suites refuse databases not named `*_test`.

### Migrations `0005` and `0006`

These steps are for a database that does not have them yet; the local `uniquerosejay` database received `0005`–`0007` on 2026-12-29 and `0008` and `0009` on 2026-12-30. `db:migrate:prod` applies every pending file, so `0007_iso_currencies.sql` (Phase 3E) runs in the same step. It is additive and safe with existing invalid currency values; see `docs/DATABASE.md`.

Both only add things: no existing column, row, constraint or index is changed or removed. They were rehearsed on `uniquerosejay_test` in a rolled-back transaction, from the exact `0001`–`0004` structure of the main database, with existing orders in place.

| | `0005_order_fulfilment.sql` | `0006_customer_enquiries.sql` |
|---|---|---|
| Adds | Five handover columns and one check on `orders`; table `order_fulfilment_history` | Tables `customer_enquiries`, `customer_enquiry_status_history`, `notification_outbox` |
| Needs | `0001` (orders), `0002` (administrators) | `0001` (`set_updated_at`), `0002` |
| Existing rows | Every order becomes `NOT_RECORDED` | None affected |
| Without it | Order administration fails | Enquiries cannot be saved |

They do not depend on each other, but the runner always applies them in number order. To apply them to an existing database (**approval**):

1. Stop the API, or choose a quiet time: `0005` briefly locks `orders`.
2. Back up and confirm the backup can be listed (step 2 above). Continue only if it can.
3. Run `db:status:prod`. It must show `0001`–`0004` applied and `0005`, `0006`, `0007`, `0008`, `0009`, `0010`, `0011` pending.
4. Run `db:migrate:prod`, then `db:status:prod` again: 0 pending.
5. Start the new API and check `/api/health/ready`, one order in the admin area and one test enquiry.

**If a file fails**, its transaction is rolled back and it stays pending; fix the cause and run the command again. If `0005` succeeds and `0006` fails, the database is still consistent. **To go back** after success, start the previous build: it ignores the new columns and tables. Restore the backup only if data is damaged, because a restore also loses everything entered since.

- **Checksums** ignore line endings, because Git can check the same file out differently on Windows and Linux. Any other edit to an applied file is still refused.
- **Known limit:** an administrator who recorded an order handover cannot be deleted directly in the database, because `0005` requires that link. The application only deactivates accounts, so this does not arise in normal use. Do not edit `0005`; if deletion is ever needed, add a new migration.

### The existing `uniquerosejay` database

It currently holds only demonstration products and has migrations `0001`–`0009` applied. Prefer a new, empty production database over promoting this one. If it is promoted, its demonstration products stay hidden from the public site, and two category group descriptions should be reworded in the admin area ("presented lookbook-style", "presented showroom-style").

## Verification checklist

- [ ] The host's repeating health checks use `/api/health` on the API and `/robots.txt` on the website. `/api/health/ready` and the home page read the database, so checking them all day stops a database such as Neon from sleeping and adds cost
- [ ] `GET /api/health` returns 200 and `GET /api/health/ready` returns `{"status":"ready"}`
- [ ] `db:status:prod` shows 0 pending
- [ ] `http://` redirects to `https://`; ports 3000 and 4000 are closed from outside
- [ ] Home, Store, each category, Hotels, Apartments, About, Contact and the four policies load on a phone and a desktop
- [ ] No product labelled as demonstration appears on `/store`
- [ ] A test enquiry returns a reference and appears in **Admin → Enquiries**
- [ ] A sixth enquiry within 15 minutes from one connection is refused, while a second connection still works (confirms `TRUST_PROXY`)
- [ ] Admin sign-in works; the session cookie is `Secure` and `HttpOnly`; a signed-out visitor is redirected from `/admin`
- [ ] An `admin` account can view but not change records
- [ ] An uploaded product image appears in the Store, can be replaced and deleted, and another is still there **after a redeploy**
- [ ] `/robots.txt` and `/sitemap.xml` show the real domain
- [ ] Backups of the database and photographs run, and a restore has been tried (see `BACKUPS.md`)

## Later releases and rollback

1. Back up, build the new version, and run `db:status:prod`.
2. Apply any pending migration after review, then restart the API, then the website.
3. To roll back, start the previous build again. Migrations are additive, so the previous version keeps working; do not reverse them by hand.

## Opening online orders

Ordering is closed by default: products show **Enquire about this product**, and the API refuses basket additions and orders. Before setting `STORE_ORDERS_ENABLED=true`, complete the Store section of `docs/CLIENT_REQUIREMENTS.md`, enter genuine products in the admin area, and enable the approved rows in `fulfilment_methods`. A new database has none, and checkout stays closed until one is enabled. To take payment, also set `PAYSTACK_SECRET_KEY`, enter the webhook URL in Paystack, and set the approved delivery charge and tax in Settings ("Online payment" in `docs/STORE_OPERATIONS.md`). Otherwise orders are requests that URJ confirms.

## Known framework issue

React error #418 on slow connections came from the React version inside Next.js 15.5, and is still present in 15.5.31. When page content is not ready at the moment React starts up inside `<main>`, React re-enters the element and compares it with its own first child, then redraws the whole page. `components/layout/PageSlot.tsx` avoids it. Keep it in `RootShell` and `AdminShell`, and do not replace it with `<main>{children}</main>`. After a Next.js upgrade, retest before removing it.

## Security summary

- Sessions: opaque tokens in `HttpOnly`, `SameSite=Lax`, `Secure` cookies; only hashes are stored. Passwords use scrypt.
- Changes require an allowed `Origin`; cross-site requests are refused.
- `admin` is read-only; changes need `super_admin`. Checked by the API, not only hidden in the interface.
- All SQL is parameterised and all input is validated. Server errors return a generic message.
- The website sends a Content-Security-Policy (inline scripts are allowed because Next.js needs them), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy` and HSTS.
- Rate limits are per visitor and in memory: they reset on restart and apply per API process.
