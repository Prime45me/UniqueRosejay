import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

import { adminRouter } from './admin/routes.js';
import { apartmentReservationRouter, apartmentRouter } from './apartments/routes.js';
import { env } from './config/env.js';
import { pool } from './db/client.js';
import { deliverInBackground } from './emails/outbox.js';
import { hotelReservationRouter, hotelRouter } from './hotels/routes.js';
import { errorHandler, notFoundHandler } from './lib/http.js';
import { healthRouter } from './routes/health.js';
import { expireUnpaidOrders } from './payments/payments.js';
import { PAYSTACK_WEBHOOK_PATH } from './payments/routes.js';
import { mediaRouter } from './routes/media.js';
import { siteRouter } from './settings/routes.js';
import { withSettings } from './settings/settings.js';
import { storeRouter } from './store/routes.js';

const app = express();

// The Next.js server proxies browser requests and forwards the visitor's address in
// X-Forwarded-For. Trust that header only from the configured proxies (loopback by default), so rate
// limits apply per visitor and cannot be bypassed by sending the header directly.
app.set('trust proxy', env.trustProxy);

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false
});

app.disable('x-powered-by');
app.use(helmet());
// Only configured origins may send credentialed requests (cookies). Requests without an Origin
// header (server-to-server, curl, Next.js server components) are allowed.
app.use(
  cors({
    origin(origin, callback) {
      callback(null, !origin || env.corsOrigins.includes(origin));
    },
    credentials: true
  })
);
app.use(
  express.json({
    limit: '1mb',
    // Paystack signs the exact bytes it sends, so its webhook needs them as well as the parsed body.
    verify: (req, _res, body) => {
      if (req.url === PAYSTACK_WEBHOOK_PATH) (req as { rawBody?: Buffer }).rawBody = body;
    }
  })
);
// The Store, Hotels, Apartments, Site and Admin routers apply their own per-route limits; everything else keeps the default.
app.use('/api', (req, res, next) =>
  /^\/(store|hotels|hotel-reservations|apartments|apartment-reservations|admin|media|site)(\/|$)/.test(req.path) || req.path === '/health'
    ? next()
    : apiLimiter(req, res, next)
);
app.use('/api', healthRouter);
app.use('/api/media', mediaRouter);
app.use('/api', withSettings);
app.use('/api/site', siteRouter);
app.use('/api/store', storeRouter);
app.use('/api/hotels', hotelRouter);
app.use('/api/hotel-reservations', hotelReservationRouter);
app.use('/api/apartments', apartmentRouter);
app.use('/api/apartment-reservations', apartmentReservationRouter);
app.use('/api/admin', adminRouter);

app.get('/', (_req, res) => {
  res.json({
    name: 'UniqueRosejay API',
    status: 'running'
  });
});

app.use('/api', notFoundHandler);
app.use(errorHandler);

const server = app.listen(env.PORT, () => {
  console.log(`UniqueRosejay server listening on port ${env.PORT} (${env.NODE_ENV})`);
  if (env.NODE_ENV === 'production' && !env.cloudinary && !process.env.MEDIA_STORAGE_DIR) {
    console.warn('MEDIA_STORAGE_DIR is not set: uploaded product images are stored inside the application folder and may be lost on redeploy. Set MEDIA_PROVIDER=cloudinary or a persistent MEDIA_STORAGE_DIR.');
  }
});

// Half-hourly, so that a hosted database that sleeps when idle (such as Neon) can do so between checks.
const BACKGROUND_CHECK_MS = 30 * 60 * 1000;

if (env.paystack) {
  if (env.NODE_ENV === 'production' && env.paystack.isTest) console.warn('PAYSTACK_SECRET_KEY is a test key: orders can be marked as paid without real money.');
  setInterval(() => {
    expireUnpaidOrders().catch((error) => console.error('Could not check unpaid orders:', (error as Error).message));
  }, BACKGROUND_CHECK_MS).unref();
}

if (env.email) setInterval(() => void deliverInBackground(), BACKGROUND_CHECK_MS).unref();

/** Finish in-flight requests, then close database connections, when the host stops or replaces the process. */
let stopping = false;
function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  console.log(`${signal} received, shutting down`);
  setTimeout(() => process.exit(1), 10_000).unref();
  server.close(() => {
    pool.end().finally(() => process.exit(0));
  });
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
