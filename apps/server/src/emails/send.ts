/*
 * Sends queued emails that are due. The API does this by itself; this command is for running it at once.
 *
 *   npm run emails:send --workspace apps/server
 */
import { pool } from '../db/client.js';
import { deliverEmails } from './outbox.js';

deliverEmails()
  .then((sent) => console.log(`Emails sent: ${sent}`))
  .catch((error) => {
    console.error('Could not send queued emails:', (error as Error).message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
