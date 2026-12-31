import { pool } from '../db/client.js';

let ready = false;

/** False until migration 0011 is applied. The Store then takes order requests without payment, as before. */
export async function hasPaymentTables(): Promise<boolean> {
  if (!ready) {
    const { rows } = await pool.query<{ ready: boolean }>("SELECT to_regclass('payments') IS NOT NULL AS ready");
    ready = rows[0].ready;
  }
  return ready;
}
