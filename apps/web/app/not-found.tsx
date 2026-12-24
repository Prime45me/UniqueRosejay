import { ButtonLink } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { Kicker } from '@/components/ui/Typography';

export default function NotFound() {
  return (
    <Container className="py-24 text-center lg:py-32">
      <Kicker>Page not found</Kicker>
      <h1 className="mt-3 text-4xl font-semibold text-ink sm:text-5xl">This page isn&rsquo;t here</h1>
      <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed text-ink-muted">
        The address may be mistyped, or the page may have moved. These links will get you back on track.
      </p>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <ButtonLink href="/">Return home</ButtonLink>
        <ButtonLink href="/store" variant="secondary">
          Visit the Store
        </ButtonLink>
      </div>
    </Container>
  );
}
