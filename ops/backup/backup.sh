#!/bin/bash
# Nightly copy of the live database and uploaded photographs. See docs/BACKUPS.md.
# A backup counts only after it has been downloaded again and restored into an empty database.
set -Eeuo pipefail

: "${DATABASE_URL:?}" "${BUCKET:?}" "${MEDIA_ORIGIN:?}"
# Everything after the last ://, because the address on the api service was once pasted twice in a row.
DB="postgresql://${DATABASE_URL##*://}"
# Dump over a direct connection: Neon's pooled address is not meant for pg_dump.
DB=${DB/-pooler./.}
STORE="bucket:$BUCKET"
STAMP=$(date -u +%Y-%m-%dT%H%M%SZ)
WORK=$(mktemp -d)
STEP="starting"

alert() {
  trap - ERR
  echo "BACKUP FAILED while $STEP" >&2
  local to=""
  to=$(PGCONNECT_TIMEOUT=10 psql "$DB" -Atqc 'SELECT staff_alert_email FROM site_settings' 2>/dev/null) || true
  to=${to:-${ALERT_EMAIL:-}}
  # Only plain addresses go into the JSON below.
  if [[ -n "${RESEND_API_KEY:-}" && -n "${EMAIL_FROM:-}" && "$to" =~ ^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+$ ]]; then
    curl -fsS -m 30 -o /dev/null https://api.resend.com/emails -H "Authorization: Bearer $RESEND_API_KEY" -H 'Content-Type: application/json' \
      -d "{\"from\":\"$EMAIL_FROM\",\"to\":[\"$to\"],\"subject\":\"URJ backup failed\",\"text\":\"Last night's website backup did not finish. It stopped while $STEP. Earlier backups are not affected. Ask your developer to check the backup service on Railway.\"}" \
      && echo "Alert email sent." >&2 || echo "The alert email could not be sent." >&2
  else
    echo "No alert email: the address or email settings are missing." >&2
  fi
  exit 1
}
trap alert ERR

STEP="copying the database"
pg_dump "$DB" --format=custom --no-owner --no-acl --file="$WORK/urj.dump"
live_tables=$(psql "$DB" -Atqc "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")

STEP="saving the database copy"
rclone copyto "$WORK/urj.dump" "$STORE/daily/urj-$STAMP.dump"

STEP="restoring the saved copy to check it"
rclone copyto "$STORE/daily/urj-$STAMP.dump" "$WORK/saved.dump"
initdb -D "$WORK/pg" -U postgres -A trust -E UTF8 --locale=C >/dev/null
pg_ctl -D "$WORK/pg" -w -o "-c listen_addresses='' -k $WORK" -l "$WORK/pg.log" start >/dev/null
createdb -h "$WORK" -U postgres check
pg_restore -h "$WORK" -U postgres -d check --no-owner --exit-on-error "$WORK/saved.dump"
check() { psql -h "$WORK" -U postgres -d check -Atqc "$1"; }
tables=$(check "SELECT count(*) FROM pg_tables WHERE schemaname = 'public'")
[[ "$tables" -gt 0 && "$tables" == "$live_tables" ]]
echo "Restored $tables tables: $(check "SELECT format('%s migrations, %s products, %s orders, %s enquiries, %s administrators', (SELECT count(*) FROM schema_migrations), (SELECT count(*) FROM products), (SELECT count(*) FROM orders), (SELECT count(*) FROM customer_enquiries), (SELECT count(*) FROM admin_users))")"

STEP="saving the photographs"
rclone lsf "$STORE/media/" > "$WORK/have" 2>/dev/null || : > "$WORK/have"
check "SELECT DISTINCT regexp_replace(src, '^/api/media/products/', '') FROM
  (SELECT src FROM product_images UNION ALL SELECT src FROM hotel_images UNION ALL SELECT src FROM apartment_images) i
  WHERE src ~ '^/api/media/products/[A-Za-z0-9-]+\.[a-z]+$'" > "$WORK/want"
added=0
while read -r file; do
  [[ -n "$file" ]] || continue
  grep -Fxq "$file" "$WORK/have" && continue
  curl -fsS -m 60 --retry 2 -o "$WORK/photo" "$MEDIA_ORIGIN/api/media/products/$file"
  rclone copyto "$WORK/photo" "$STORE/media/$file"
  added=$((added + 1))
done < "$WORK/want"

# Old copies go only now that tonight's has been proved. Photographs are never removed.
STEP="tidying old backups"
month=$(date -u +%Y-%m)
if [[ -z "$(rclone lsf "$STORE/monthly/" --include "urj-$month-*" 2>/dev/null || true)" ]]; then
  rclone copyto "$WORK/saved.dump" "$STORE/monthly/urj-$STAMP.dump"
fi
rclone delete "$STORE/daily/" --min-age 30d
rclone delete "$STORE/monthly/" --min-age 370d

pg_ctl -D "$WORK/pg" -m immediate stop >/dev/null || true
echo "BACKUP OK: daily/urj-$STAMP.dump ($(stat -c %s "$WORK/urj.dump") bytes), $added new photographs, $(rclone lsf "$STORE/daily/" | wc -l) daily and $(rclone lsf "$STORE/monthly/" | wc -l) monthly copies kept."
