import Link from 'next/link';
import { ArrowLink } from '@/components/ui/Button';
import { Media } from '@/components/ui/Media';
import { Kicker } from '@/components/ui/Typography';
import type { Showcase } from '@/lib/types';

/** Wide editorial row, used on the Hotels landing page. Alternates sides on large screens. */
export function ShowcaseRow({ showcase, href, reverse = false }: { showcase: Showcase; href: string; reverse?: boolean }) {
  return (
    <article className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12 lg:gap-12">
      <Link
        href={href}
        className={`group block overflow-hidden rounded-sm bg-surface lg:col-span-7 ${reverse ? 'lg:order-2' : ''}`}
        aria-label={`Explore ${showcase.name}`}
      >
        <Media
          image={showcase.images[0]}
          frameClassName="aspect-[4/3] sm:aspect-[16/10]"
          sizes="(min-width: 1024px) 700px, 100vw"
          imageClassName="transition-transform duration-500 group-hover:scale-[1.02]"
        />
      </Link>
      <div className="lg:col-span-5">
        <Kicker>{showcase.tagline}</Kicker>
        <h3 className="mt-2 font-display text-3xl font-semibold leading-tight text-ink sm:text-4xl">{showcase.name}</h3>
        <p className="mt-4 text-sm leading-relaxed text-ink-muted">{showcase.summary}</p>
        <ArrowLink href={href} className="mt-6">
          Explore {showcase.name}
        </ArrowLink>
      </div>
    </article>
  );
}

/** Compact card, used on the Apartments landing page. */
export function ShowcaseCard({ showcase, href }: { showcase: Showcase; href: string }) {
  return (
    <article className="group flex h-full flex-col">
      <Link href={href} aria-label={`Explore ${showcase.name}`} className="block overflow-hidden rounded-sm bg-surface">
        <Media
          image={showcase.images[0]}
          frameClassName="aspect-[4/3]"
          sizes="(min-width: 1024px) 400px, (min-width: 768px) 50vw, 100vw"
          imageClassName="transition-transform duration-500 group-hover:scale-[1.02]"
        />
      </Link>
      <Kicker className="mt-5">{showcase.tagline}</Kicker>
      <h3 className="mt-2 font-display text-2xl font-semibold text-ink">{showcase.name}</h3>
      <p className="mt-2 text-sm leading-relaxed text-ink-muted">{showcase.summary}</p>
      <ArrowLink href={href} className="mt-auto pt-5">
        View interiors
      </ArrowLink>
    </article>
  );
}

export const REPRESENTATIVE_NOTE = 'Photography is representative and does not show URJ properties.';

/** The single, quiet disclosure that photography is not of a URJ property. */
export function RepresentativeNote({ children }: { children?: React.ReactNode }) {
  return (
    <p className="text-xs leading-relaxed text-ink-subtle">
      {REPRESENTATIVE_NOTE}
      {children ? <> {children}</> : null}
    </p>
  );
}
