import type { ReactNode } from 'react';
import { ButtonLink } from '@/components/ui/Button';
import { Kicker } from '@/components/ui/Typography';

/** Dark closing panel that leads to an enquiry. */
export function EnquiryBand({
  kicker,
  title,
  children,
  href,
  cta
}: {
  kicker: string;
  title: string;
  children: ReactNode;
  href: string;
  cta: string;
}) {
  return (
    <section className="grid grid-cols-1 gap-6 rounded-sm bg-ink p-8 text-canvas sm:p-12 lg:grid-cols-12 lg:items-center">
      <div className="lg:col-span-8">
        <Kicker tone="light">{kicker}</Kicker>
        <h2 className="mt-2 text-3xl font-semibold sm:text-4xl">{title}</h2>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/80">{children}</p>
      </div>
      <div className="lg:col-span-4 lg:text-right">
        <ButtonLink href={href} variant="inverse" arrow>
          {cta}
        </ButtonLink>
      </div>
    </section>
  );
}
