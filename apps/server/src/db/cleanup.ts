/*
 * Removes expired baskets, administrator sessions and password reset links.
 *
 *   npm run db:cleanup --workspace apps/server             # dry run: report only
 *   npm run db:cleanup --workspace apps/server -- --apply  # delete
 *
 * They stop working the moment they expire; the grace period only keeps recent ones for troubleshooting.
 * Orders, stock and the audit log do not refer to them. Basket lines are removed with their basket.
 */
import { pool } from './client.js';

const GRACE_DAYS = 7;
const TARGETS = [
  ['expired baskets', 'carts'],
  ['expired administrator sessions', 'admin_sessions'],
  ['expired password reset links', 'admin_password_resets']
] as const;

async function main() {
  const apply = process.argv.includes('--apply');
  const { rows } = await pool.query<{ name: string }>('SELECT current_database() AS name');
  console.log(`Database: ${rows[0].name}. Expired more than ${GRACE_DAYS} days ago:`);
  for (const [label, table] of TARGETS) {
    const where = `FROM ${table} WHERE expires_at < now() - make_interval(days => $1)`;
    const count = apply
      ? (await pool.query(`DELETE ${where}`, [GRACE_DAYS])).rowCount
      : (await pool.query<{ n: number }>(`SELECT count(*)::int AS n ${where}`, [GRACE_DAYS])).rows[0].n;
    console.log(`  ${label}: ${count} ${apply ? 'deleted' : 'would be deleted'}`);
  }
  if (!apply) console.log('Dry run only. Re-run with --apply to delete.');
}

main()
  .catch((error) => {
    console.error('Clean-up failed:', (error as Error).message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
