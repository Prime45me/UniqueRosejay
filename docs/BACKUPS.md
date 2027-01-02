# Backups

A Railway service named `backup` runs every night at 02:00 (Ghana time, UTC) from `ops/backup/`. It copies the live Neon database and the uploaded photographs into the private Railway bucket `urj-backups`.

Each night it:

1. copies the whole database with `pg_dump` and saves it as `daily/urj-<time>.dump`
2. downloads that saved copy and **restores it into a throwaway database**, checking that no table is missing
3. saves any new photographs under `media/`
4. saves the first copy of each month under `monthly/`, then removes daily copies over 30 days old and monthly copies over 370 days old. Photographs are never removed.

If a step fails, old copies are kept and an email goes to the staff alert address in Settings (or `ALERT_EMAIL` if the database cannot be reached). No email is sent if the job never starts, so look at the `backup` service on Railway now and then. A good run ends with `BACKUP OK`.

## What is not covered

- Changes since the last run. Neon's own history covers the most recent hours (6 on the free plan, 7 days on Launch).
- Losing the whole Railway account. Download a copy to another place from time to time.
- Secret keys and other Railway variables.

## Service settings

| Setting | Value |
| --- | --- |
| Source | This repository, root directory `/ops/backup`, built with its `Dockerfile` |
| Schedule | `0 2 * * *`, never restarted |
| `DATABASE_URL`, `RESEND_API_KEY` | References to the `api` service |
| `MEDIA_ORIGIN` | The private address of `api` |
| `BUCKET`, `RCLONE_CONFIG_BUCKET_*` | References to the bucket |
| `EMAIL_FROM`, `ALERT_EMAIL` | Sender and fallback address for the failure email |

The image's PostgreSQL version must not be older than the live database's.

## Restoring

1. Download a copy: on Railway open `urj-backups`, or use `railway bucket credentials` with any S3 tool.
2. Restore it into a **new, empty** database, never over the live one:

   ```powershell
   pg_restore --no-owner --no-acl --exit-on-error -d "<address of the new database>" urj-<time>.dump
   ```

3. Check the orders and products, then point `DATABASE_URL` on the `api` service to the new database.

Copies hold customer names, addresses and phone numbers. Keep them private and never commit them.
