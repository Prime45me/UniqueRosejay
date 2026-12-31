import Link from 'next/link';
import { Wordmark } from '@/components/layout/Wordmark';
import { Container } from '@/components/ui/Container';
import { Icon } from '@/components/ui/Icon';
import { getStoreCategories } from '@/lib/content';
import { COLLECTIONS, collectionHref } from '@/lib/store/collections';
import { POLICY_NAV, SITE } from '@/lib/site';
import { contactChannels, getSiteDetails } from '@/lib/siteDetails';

const linkClass = 'text-ink transition-colors hover:text-accent';

function FooterColumn({ title, links }: { title: string; links: { label: string; href: string }[] }) {
  return (
    <div>
      <h2 className="font-sans text-kicker font-semibold uppercase text-ink-muted">{title}</h2>
      <ul className="mt-4 space-y-2.5 text-sm">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className={linkClass}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Four-column footer. */
export async function SiteFooter() {
  const [categories, { contact }] = await Promise.all([getStoreCategories(), getSiteDetails()]);
  const channels = contactChannels(contact);

  return (
    <footer className="border-t border-hairline bg-surface text-ink">
      <Container className="py-14">
        <div className="grid grid-cols-1 gap-10 border-b border-hairline pb-12 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <Wordmark size="footer" asLink={false} />
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-ink-muted">
              Fashion, beauty and home essentials, considered hospitality and places to live, from one enterprise.
            </p>
            {channels.length ? (
              <dl className="mt-5 max-w-xs space-y-2 text-sm">
                {channels.map((channel) => (
                  <div key={channel.label}>
                    <dt className="sr-only">{channel.label}</dt>
                    <dd className="flex items-start gap-2.5 text-ink-muted">
                      <Icon name={channel.icon} className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      {channel.href ? (
                        <a href={channel.href} className={`min-w-0 break-words ${linkClass}`}>
                          {channel.label === 'WhatsApp' ? `WhatsApp ${channel.value}` : channel.value}
                        </a>
                      ) : (
                        <span className="min-w-0 whitespace-pre-line break-words">{channel.value}</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : null}
          </div>

          <FooterColumn
            title="Store"
            links={[
              { label: 'All categories', href: '/store' },
              ...COLLECTIONS.map((collection) => ({ label: collection.name, href: collectionHref(collection.slug) })),
              ...categories.map((category) => ({ label: category.name, href: `/store?category=${category.slug}` }))
            ]}
          />

          <FooterColumn
            title="Hotels & Apartments"
            links={[
              { label: 'Hotels', href: '/hotels' },
              { label: 'Apartments', href: '/apartments' }
            ]}
          />

          <FooterColumn
            title="Company"
            links={[
              { label: `About ${SITE.abbreviation}`, href: '/about' },
              { label: 'Contact', href: '/contact' },
              ...POLICY_NAV
            ]}
          />
        </div>

        <div className="flex flex-col items-start justify-between gap-4 pt-8 text-xs text-ink-muted sm:flex-row sm:items-center">
          <p>
            © {new Date().getFullYear()} {SITE.name} ({SITE.abbreviation}).
          </p>
          <p>{SITE.tagline}</p>
        </div>
      </Container>
    </footer>
  );
}
