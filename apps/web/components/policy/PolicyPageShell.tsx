import Link from 'next/link';
import type { ReactNode } from 'react';
import { Container } from '@/components/ui/Container';
import { Kicker } from '@/components/ui/Typography';
import { POLICY_NAV } from '@/lib/site';

export interface PolicySection {
  id: string;
  title: string;
  body: ReactNode;
}

const inlineLink = 'text-ink underline underline-offset-2 hover:text-accent';

export function EnquiryLink({ children = 'contact page', area }: { children?: ReactNode; area?: string }) {
  return (
    <Link href={area ? `/contact?area=${area}` : '/contact'} className={inlineLink}>
      {children}
    </Link>
  );
}

export function PolicyLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={inlineLink}>
      {children}
    </Link>
  );
}

/**
 * Shared policy layout: introduction, contents and numbered sections.
 *
 * The wording is a first draft that URJ and its legal adviser still have to review. That status, and the
 * facts each policy is waiting for, are recorded in docs/CLIENT_REQUIREMENTS.md, not on the page. Do not
 * add dates, periods, guarantees, company details or statements of approval until they are confirmed.
 */
export function PolicyPageShell({ title, intro, path, sections }: { title: string; intro: ReactNode; path: string; sections: PolicySection[] }) {
  return (
    <Container className="py-12 lg:py-16">
      <header className="max-w-3xl border-b border-hairline pb-10 lg:max-w-none">
        <Kicker>Policies</Kicker>
        <h1 className="mt-2 text-4xl font-semibold text-ink sm:text-5xl">{title}</h1>
        <p className="mt-4 max-w-2xl text-base leading-relaxed text-ink-muted">{intro}</p>
      </header>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
        <nav aria-label="On this page" className="lg:col-span-4">
          <div className="lg:sticky lg:top-24">
            <h2 className="font-sans text-kicker font-semibold uppercase text-ink-muted">On this page</h2>
            <ol className="mt-4 space-y-2.5 text-sm">
              {sections.map((section, index) => (
                <li key={section.id} className="flex gap-3">
                  <span className="w-5 shrink-0 font-mono text-xs leading-5 text-accent">{index + 1}</span>
                  <a href={`#${section.id}`} className="text-ink hover:text-accent">
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </div>
        </nav>

        <article className="space-y-10 lg:col-span-8">
          {sections.map((section, index) => (
            <section key={section.id} id={section.id} aria-labelledby={`${section.id}-title`} className="scroll-mt-24">
              <h2 id={`${section.id}-title`} className="font-display text-2xl font-semibold text-ink sm:text-3xl">
                {index + 1}. {section.title}
              </h2>
              <div className="mt-3 max-w-2xl space-y-3 text-sm leading-relaxed text-ink-muted [&_li]:pl-1 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">
                {section.body}
              </div>
            </section>
          ))}

          <nav aria-label="Other policies" className="flex flex-wrap gap-x-6 gap-y-2 border-t border-hairline pt-6 text-sm">
            {POLICY_NAV.filter((item) => item.href !== path).map((item) => (
              <Link key={item.href} href={item.href} className="font-medium text-ink hover:text-accent">
                {item.label}
              </Link>
            ))}
          </nav>
        </article>
      </div>
    </Container>
  );
}
