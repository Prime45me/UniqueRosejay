'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { buttonClasses } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Kicker } from '@/components/ui/Typography';

/** Error boundary for every page without its own. Never shows technical details to visitors. */
export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Container className="py-24 text-center lg:py-32">
      <Kicker>Something went wrong</Kicker>
      <h1 className="mt-3 text-4xl font-semibold text-ink sm:text-5xl">We couldn&rsquo;t show this page</h1>
      <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-ink-muted">Please try again in a moment.</p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <button type="button" onClick={reset} className={buttonClasses('primary')}>
          Try again
        </button>
        <Link href="/" className={buttonClasses('secondary')}>
          Return home
        </Link>
      </div>
    </Container>
  );
}
