import type { ReactNode } from 'react';

/**
 * Renders the routed page inside a layout element such as <main>. Do not inline it as
 * `<main>{children}</main>`.
 *
 * Next.js can hand `children` over before the route's scripts have loaded. The React version bundled with
 * Next.js 15.5 resumes a suspended HTML element without rewinding its hydration position, so <main> is
 * compared with its own first child: error #418, and the whole page is rendered again in the browser.
 * Suspending in a component instead of the element avoids that. See docs/DEPLOYMENT.md, "Known framework issue".
 */
export function PageSlot({ children }: { children: ReactNode }) {
  return children;
}
