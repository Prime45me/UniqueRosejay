import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Kicker } from '@/components/ui/Typography';

/** Shown on the basket and checkout pages while URJ has not opened online ordering. */
export function OrderingClosed() {
  return (
    <Container className="py-20 text-center lg:py-28">
      <Kicker>Store</Kicker>
      <h1 className="mt-2 text-4xl font-semibold text-ink sm:text-5xl">Buying is by enquiry</h1>
      <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-ink-muted">
        Orders are not taken through the website at present. Tell us what you are looking for and the URJ team will reply.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/contact?area=store">Send an enquiry</ButtonLink>
        <ButtonLink href="/store" variant="secondary">
          Return to the Store
        </ButtonLink>
      </div>
    </Container>
  );
}
