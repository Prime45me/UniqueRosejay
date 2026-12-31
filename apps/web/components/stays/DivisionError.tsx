'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { buttonClasses } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Icon } from '@/components/ui/Icon';
import { Kicker } from '@/components/ui/Typography';

/** Hotels and Apartments error boundary: shown when the API is unreachable or fails. Offers a retry. */
export function DivisionError({ name, error, reset }: { name: string; error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <Container className="py-24 text-center lg:py-32">
      <Icon name="alert" className="mx-auto h-7 w-7 text-status-negative" />
      <Kicker className="mt-5">{name} unavailable</Kicker>
      <h1 className="mt-3 text-4xl font-semibold text-ink">We couldn&rsquo;t load this page</h1>
      <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-ink-muted">
        Something interrupted the page. Please try again in a moment.
      </p>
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
