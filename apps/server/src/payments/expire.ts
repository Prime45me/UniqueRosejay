/*
 * Cancels unpaid orders whose holding time is over and restores their stock. The API does this every few
 * minutes by itself; this command is for running it at once or from an external schedule.
 *
 *   npm run orders:expire --workspace apps/server
 */
import { pool } from '../db/client.js';
import { expireUnpaidOrders } from './payments.js';

expireUnpaidOrders()
  .then((references) => console.log(`Unpaid orders cancelled: ${references.length}${references.length ? ` (${references.join(', ')})` : ''}`))
  .catch((error) => {
    console.error('Could not check unpaid orders:', (error as Error).message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
