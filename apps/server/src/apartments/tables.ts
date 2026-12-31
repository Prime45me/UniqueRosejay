import { pool } from '../db/client.js';

let ready = false;

/** False until migration 0009 is applied. Everything outside Apartments keeps working without it. */
export async function hasApartmentTables(): Promise<boolean> {
  if (!ready) {
    const { rows } = await pool.query<{ ready: boolean }>("SELECT to_regclass('apartment_reservations') IS NOT NULL AS ready");
    ready = rows[0].ready;
  }
  return ready;
}
