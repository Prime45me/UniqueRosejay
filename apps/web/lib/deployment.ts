/**
 * True when the website is published without the URJ API (FRONTEND_ONLY=true at build time).
 * The Store then shows its local sections, and enquiries, the basket, checkout and admin are switched off
 * instead of failing. next.config.mjs inlines the value, so client components can read it too.
 */
export const FRONTEND_ONLY = process.env.FRONTEND_ONLY === 'true';

/**
 * EmailJS account identifiers. All three are public by design (EmailJS is called from the browser);
 * the EmailJS private key must never be added here.
 */
const serviceId = process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID?.trim();
const templateId = process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID?.trim();
const publicKey = process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY?.trim();

/** Set only when enquiries go by email: the website runs without the API and EmailJS is configured. */
export const EMAILJS = FRONTEND_ONLY && serviceId && templateId && publicKey ? { serviceId, templateId, publicKey } : null;
