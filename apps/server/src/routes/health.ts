import { Router } from 'express';
import { testDatabaseConnection } from '../db/client.js';

export const healthRouter = Router();

/** Liveness: the process is up. Does not touch the database. */
healthRouter.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'uniquerosejay-server',
    timestamp: new Date().toISOString()
  });
});

/** Readiness: the database answers. Use for deployment checks and monitoring. */
healthRouter.get('/health/ready', async (_req, res) => {
  try {
    await testDatabaseConnection();
    res.json({ status: 'ready' });
  } catch (error) {
    console.error('Readiness check failed:', (error as Error).message);
    res.status(503).json({ status: 'unavailable' });
  }
});
