import pg from 'pg';
import { env } from '../config/env.js';

const { Pool } = pg;

export const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 10_000
});

// An idle connection dropped by the database emits 'error' on the pool; unhandled, it would end the process.
pool.on('error', (error) => {
  console.error('Idle database connection failed:', error.message);
});

export async function testDatabaseConnection() {
  const client = await pool.connect();
  try {
    const result = await client.query('SELECT 1 AS ok');
    return result.rows[0];
  } finally {
    client.release();
  }
}
