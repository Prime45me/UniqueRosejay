import Link from 'next/link';
import { EnquiryForm, type EnquiryArea } from '@/components/enquiry/EnquiryForm';
import { Container } from '@/components/ui/Container';
import { Kicker } from '@/components/ui/Typography';

/** Enquiry page about one showcase. */
export function EnquiryPage({
  area,
  name,
  backHref,
  intro,
  placeholder
}: {
  area: EnquiryArea;
  name: string;
  backHref: string;
  intro: string;
  placeholder: string;
}) {
  return (
    <Container className="py-10 lg:py-14">
      <div className="mx-auto max-w-3xl">
        <Link href={backHref} className="text-xs font-medium text-ink-muted hover:text-ink">
          ← Back to {name}
        </Link>
        <Kicker className="mt-6">{area}</Kicker>
        <h1 className="mt-2 text-4xl font-semibold text-ink sm:text-5xl">Send an enquiry</h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">{intro}</p>
        <div className="mt-8 rounded-sm border border-hairline bg-surface-elevated p-5 sm:p-8">
          <EnquiryForm area={area} subject={`${area}: ${name}`} messagePlaceholder={placeholder} />
        </div>
      </div>
    </Container>
  );
}
