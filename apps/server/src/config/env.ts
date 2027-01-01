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

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Explicit true/false only, so a typo stops the server instead of silently changing behaviour. */
const flag = z
  .enum(['true', 'false'])
  .default('false')
  .transform((value) => value === 'true');

const envSchema = z
  .object({
    PORT: z.coerce.number().int().positive().default(4000),
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    DATABASE_URL: z.string().min(1).default('postgresql://postgres@localhost:5001/uniquerosejay'),
    /** Comma-separated list of browser origins allowed to call the API with credentials. */
    CORS_ORIGINS: z.string().default('http://localhost:3000'),
    POSTGRES_PASSWORD: z.string().min(1).optional(),
    /**
     * Which proxies may supply the visitor's address in X-Forwarded-For (Express "trust proxy").
     * Rate limits are per visitor, so this must match the hosting layout: a comma-separated list of
     * addresses, CIDR ranges or "loopback" / "linklocal" / "uniquelocal", or a number of hops.
     */
    TRUST_PROXY: z
      .string()
      .trim()
      .min(1)
      .default('loopback')
      .refine((value) => value.toLowerCase() !== 'true', 'Trusting every proxy lets visitors spoof their address'),
    /** Where new product images are stored: this server's disk, or Cloudinary (see docs/DEPLOYMENT.md). */
    MEDIA_PROVIDER: z.enum(['local', 'cloudinary']).default('local'),
    CLOUDINARY_CLOUD_NAME: z.string().trim().regex(/^[A-Za-z0-9_-]*$/, 'must be the cloud name only').optional(),
    CLOUDINARY_API_KEY: z.string().trim().optional(),
    CLOUDINARY_API_SECRET: z.string().trim().optional(),
    CLOUDINARY_FOLDER: z.string().trim().regex(/^[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/, 'must be a folder path such as urj/products').default('urj/products'),
    /** Replaces both Cloudinary hosts with a local stand-in for the integration tests. Test mode only. */
    CLOUDINARY_TEST_ORIGIN: z.string().optional(),
    /** Shows is_demo products on the public Store. For local design work only; refused in production. */
    STORE_SHOW_DEMO_PRODUCTS: flag,
    /** Opens the basket and order requests. Leave false until URJ has approved its commercial terms. */
    STORE_ORDERS_ENABLED: flag,
    /** Paystack secret key. Server-side only. Checkout asks for payment once this and the charges in Settings are set. */
    PAYSTACK_SECRET_KEY: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.string().trim().regex(/^sk_(test|live)_[A-Za-z0-9]+$/, 'must be the secret key, starting with sk_test_ or sk_live_').optional()
    ),
    /** Replaces the Paystack API with a local stand-in for the integration tests. Test mode only. */
    PAYSTACK_TEST_ORIGIN: z.string().optional(),
    /** How long an unpaid order keeps its stock before it is cancelled. */
    PAYMENT_HOLD_MINUTES: z.coerce.number().int().min(15).max(1440).default(60),
    /** Resend key. Server-side only; "Sending access" is enough. Without it no email is sent. */
    RESEND_API_KEY: z.preprocess(
      (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
      z.string().trim().regex(/^re_[A-Za-z0-9_]+$/, 'must be a Resend API key, starting with re_').optional()
    ),
    /** Who emails come from. The domain must be verified in Resend. */
    EMAIL_FROM: z
      .string()
      .trim()
      .regex(/^[^<>\r\n]{1,80} <[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>$/, 'must look like Unique RoseJay <orders@mail.example.com>')
      .default('Unique RoseJay <orders@mail.uniquerosejay.com>'),
    /** Replaces Resend with a local stand-in for the integration tests. Test mode only. */
    RESEND_TEST_ORIGIN: z.string().optional(),
    /** Opens hotel reservation requests. Leave false until URJ has approved its reservation rules. */
    HOTEL_RESERVATIONS_ENABLED: flag,
    /** Opens apartment reservation requests. Leave false until URJ has approved its arrangements. */
    APARTMENT_RESERVATIONS_ENABLED: flag
  })
  .superRefine((value, ctx) => {
    const issue = (path: string, message: string) => ctx.addIssue({ code: 'custom', path: [path], message });
    if (value.MEDIA_PROVIDER === 'cloudinary') {
      for (const name of ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'] as const) {
        if (!value[name]) issue(name, 'must be set when MEDIA_PROVIDER is cloudinary');
      }
    }
    if (value.CLOUDINARY_TEST_ORIGIN && value.NODE_ENV !== 'test') issue('CLOUDINARY_TEST_ORIGIN', 'is only allowed when NODE_ENV is test');
    if (value.PAYSTACK_TEST_ORIGIN && value.NODE_ENV !== 'test') issue('PAYSTACK_TEST_ORIGIN', 'is only allowed when NODE_ENV is test');
    if (value.RESEND_TEST_ORIGIN && value.NODE_ENV !== 'test') issue('RESEND_TEST_ORIGIN', 'is only allowed when NODE_ENV is test');
    if (value.PAYSTACK_SECRET_KEY?.startsWith('sk_live_') && value.NODE_ENV !== 'production') {
      issue('PAYSTACK_SECRET_KEY', 'must be a test key outside production, so that no real money is taken');
    }
    if (value.NODE_ENV !== 'production') return;

    // Development defaults must never be used silently in production.
    if (!process.env.DATABASE_URL) issue('DATABASE_URL', 'must be set in production');
    if (!process.env.CORS_ORIGINS) issue('CORS_ORIGINS', 'must be set to the public website origin in production');
    if (value.STORE_SHOW_DEMO_PRODUCTS) {
      issue('STORE_SHOW_DEMO_PRODUCTS', 'must not be true in production: demonstration products are not URJ inventory');
    }
    for (const origin of value.CORS_ORIGINS.split(',').map((entry) => entry.trim()).filter(Boolean)) {
      let url: URL;
      try {
        url = new URL(origin);
      } catch {
        issue('CORS_ORIGINS', 'must be a comma-separated list of origins such as https://www.example.com');
        continue;
      }
      if (url.origin !== origin) issue('CORS_ORIGINS', 'must contain origins only (scheme and host, no path or trailing slash)');
      if (url.protocol !== 'https:' && !LOCAL_HOSTS.has(url.hostname)) issue('CORS_ORIGINS', 'must use https in production');
    }
  });

const result = envSchema.safeParse(process.env);
if (!result.success) {
  // Names and reasons only: values may be secrets.
  console.error('Invalid server configuration:');
  for (const issue of result.error.issues) console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}
const parsed = result.data;
const { POSTGRES_PASSWORD, CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET, CLOUDINARY_FOLDER, CLOUDINARY_TEST_ORIGIN, PAYSTACK_SECRET_KEY, PAYSTACK_TEST_ORIGIN, RESEND_API_KEY, EMAIL_FROM, RESEND_TEST_ORIGIN, ...config } = parsed;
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
  /** Set only when Cloudinary is the media provider. Server-side only; never log this object. */
  cloudinary:
    config.MEDIA_PROVIDER === 'cloudinary'
      ? {
          cloudName: CLOUDINARY_CLOUD_NAME!,
          apiKey: CLOUDINARY_API_KEY!,
          apiSecret: CLOUDINARY_API_SECRET!,
          folder: CLOUDINARY_FOLDER,
          apiBase: CLOUDINARY_TEST_ORIGIN ?? 'https://api.cloudinary.com',
          deliveryBase: CLOUDINARY_TEST_ORIGIN ?? 'https://res.cloudinary.com'
        }
      : null,
  /** Set only when Paystack is configured. Server-side only; never log this object. */
  paystack: PAYSTACK_SECRET_KEY
    ? {
        secretKey: PAYSTACK_SECRET_KEY,
        isTest: PAYSTACK_SECRET_KEY.startsWith('sk_test_'),
        apiBase: PAYSTACK_TEST_ORIGIN ?? 'https://api.paystack.co'
      }
    : null,
  /** Set only when Resend is configured. Tests never reach the real service. Server-side only; never log this object. */
  email:
    RESEND_API_KEY && (config.NODE_ENV !== 'test' || RESEND_TEST_ORIGIN)
      ? { apiKey: RESEND_API_KEY, from: EMAIL_FROM, apiBase: RESEND_TEST_ORIGIN ?? 'https://api.resend.com' }
      : null,
  DATABASE_URL: databaseUrl.toString(),
  corsOrigins: config.CORS_ORIGINS.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  trustProxy: /^\d+$/.test(config.TRUST_PROXY) ? Number(config.TRUST_PROXY) : config.TRUST_PROXY.split(',').map((entry) => entry.trim())
};
