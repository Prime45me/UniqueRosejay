import { pool } from '../db/client.js';

let ready = false;

/** False until migration 0008 is applied. Everything outside Hotels keeps working without it. */
export async function hasHotelTables(): Promise<boolean> {
  if (!ready) {
    const { rows } = await pool.query<{ ready: boolean }>("SELECT to_regclass('hotel_reservations') IS NOT NULL AS ready");
    ready = rows[0].ready;
  }
  return ready;
}
