# Database migrations

Forward-only SQL files, applied in order by `npm run db:migrate -w apps/server`.

- Name files `NNNN_short_description.sql`, for example `0001_catalogue.sql`.
- Each file runs in its own transaction and is recorded in `schema_migrations` with a checksum. Line endings are ignored when checksums are compared.
- `npm run db:status -w apps/server` is read-only; if the history table does not exist, it reports all migrations as pending without creating the table.
- Never edit a migration that has been applied anywhere. Add a new one.
- Do not drop or recreate tables without explicit approval.

Business migrations (all are applied to `uniquerosejay` and `uniquerosejay_test`, except `0012`, which is only on the test database; see `docs/DEPLOYMENT.md` before applying them elsewhere):

- `0001_store.sql` - Store catalogue, cart and order schema.
- `0002_admin.sql` - Administration and RBAC foundation.
- `0003_store_ops.sql` - Store operational management and inventory history.
- `0004_store_hardening.sql` - Idempotency and cancellation restock safeguards.
- `0005_order_fulfilment.sql` - Additive internal fulfilment preparation and handover history.
- `0006_customer_enquiries.sql` - Additive customer enquiry inbox, status history and notification outbox.
- `0007_iso_currencies.sql` - Additive ISO 4217 reference table and currency foreign keys.
- `0008_hotels.sql` - Additive hotels, accommodation categories, photographs and reservation requests.
- `0009_apartments.sql` - Additive apartments, photographs and reservation requests.
- `0010_site_settings.sql` - Additive one-row table for the business settings edited in the admin workspace.
- `0011_payments.sql` - Additive payment attempts, delivery charge and tax.
- `0012_admin_password_resets.sql` - Additive single-use links for resetting an administrator password by email.
