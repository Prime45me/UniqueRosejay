const production = process.env.NODE_ENV === 'production';

// Same condition as EMAILJS in lib/deployment.ts: only then may the browser contact EmailJS.
const emailJs =
  process.env.FRONTEND_ONLY?.trim() === 'true' &&
  ['SERVICE_ID', 'TEMPLATE_ID', 'PUBLIC_KEY'].every((name) => process.env[`NEXT_PUBLIC_EMAILJS_${name}`]?.trim());

/** Publishes the website without the API (see lib/deployment.ts). Must be asked for explicitly. */
const frontendOnly = process.env.FRONTEND_ONLY?.trim() === 'true';

/**
 * Express API origin, reachable from the Next.js server. Browser requests to /api/* are proxied to
 * it, so cart, order and admin cookies are first-party and the API needs no cross-site cookies.
 * The proxy target is fixed at build time and Server Components read it at run time, so production
 * needs the same value for `next build` and `next start`; a missing value stops both.
 */
function apiOrigin() {
  const value = process.env.API_ORIGIN?.trim();
  if (!value) {
    if (production) throw new Error('API_ORIGIN must be set to the Express API origin (see docs/DEPLOYMENT.md).');
    return 'http://localhost:4000';
  }
  if (new URL(value).origin !== value) throw new Error('API_ORIGIN must be an origin only, such as http://10.0.0.5:4000 (no path or trailing slash).');
  return value;
}

// Next.js injects inline bootstrap scripts, so script-src needs 'unsafe-inline'; everything is same-origin.
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${production ? '' : " 'unsafe-eval'"}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  `connect-src 'self'${emailJs ? ' https://api.emailjs.com' : ''}${production ? '' : ' ws:'}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'"
].join('; ');

const securityHeaders = [
  { key: 'Content-Security-Policy', value: contentSecurityPolicy },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  // Browsers ignore this over plain http. Subdomains are left out because the final domain is not decided.
  ...(production ? [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }] : [])
];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  env: { FRONTEND_ONLY: frontendOnly ? 'true' : 'false' },
  async redirects() {
    // The admin workspace cannot work without the API.
    return frontendOnly ? [{ source: '/admin/:path*', destination: '/', permanent: false }] : [];
  },
  async rewrites() {
    if (frontendOnly) return [];
    return [{ source: '/api/:path*', destination: `${apiOrigin()}/api/:path*` }];
  },
  async headers() {
    return [
      // The API sets its own headers (including a stricter policy for uploaded images).
      { source: '/((?!api/).*)', headers: securityHeaders },
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] }
    ];
  }
};

/** `next build` checks API_ORIGIN through rewrites(); `next start` reads the built routes, so check it here. */
export default function config(phase) {
  if (phase === 'phase-production-server' && !frontendOnly) apiOrigin();
  return nextConfig;
}
