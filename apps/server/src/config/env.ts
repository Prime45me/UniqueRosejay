import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

/*
 * The shared .env lives at the repository root, but workspace scripts run with apps/server as the
 * working directory. Load the root file explicitly (falling back to a local apps/server/.env) so
 * `npm run dev -w apps/server` and `npm run dev` from the root behave the same.
 * Variables already set in the environment always take precedence.
 */
const here = dirname(fileURLToPath(import.meta.url));
const databaseUrlProvidedByProcess = process.env.DATABASE_URL !== undefined;
const postgresPasswordProvidedByProcess = process.env.POSTGRES_PASSWORD !== undefined;
for (const candidate of [resolve(here, '../../../../.env'), resolve(here, '../../.env')]) {
  if (existsSync(candidate)) {
    dotenv.config({ path: candidate });
  }
}

const PLACEHOLDER_SECRETS = new Set(['local-dev-secret-change-me', 'replace-me-with-a-long-random-secret']);

const envSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(4000),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    DATABASE_URL: z.string().min(1).default('postgresql://postgres@localhost:5001/uniquerosejay'),
    JWT_SECRET: z.string().default('local-dev-secret-change-me'),
    /** Comma-separated list of browser origins allowed to call the API with credentials. */
    CORS_ORIGINS: z.string().default('http://localhost:3000'),
    NEXT_PUBLIC_API_URL: z.string().default('http://localhost:4000/api'),
    POSTGRES_PASSWORD: z.string().min(1).optional()
  })
  .superRefine((value, ctx) => {
    if (value.NODE_ENV === 'production' && (PLACEHOLDER_SECRETS.has(value.JWT_SECRET) || value.JWT_SECRET.length < 32)) {
      ctx.addIssue({
        code: 'custom',
        path: ['JWT_SECRET'],
        message: 'JWT_SECRET must be set to a unique value of at least 32 characters in production'
      });
    }
  });

const parsed = envSchema.parse(process.env);
const { POSTGRES_PASSWORD, ...config } = parsed;
const databaseUrl = new URL(config.DATABASE_URL);
// An explicit process-level DATABASE_URL takes precedence over a password loaded from dotenv.
const useSeparatePostgresPassword =
  POSTGRES_PASSWORD !== undefined &&
  (postgresPasswordProvidedByProcess || !databaseUrlProvidedByProcess);
if (useSeparatePostgresPassword) {
  databaseUrl.password = POSTGRES_PASSWORD;
}

export const env = {
  ...config,
  DATABASE_URL: databaseUrl.toString(),
  corsOrigins: config.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
};
