import type { Metadata } from 'next';
import { EnquiryLink, PolicyLink, PolicyPageShell, type PolicySection } from '@/components/policy/PolicyPageShell';
import { pageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const metadata: Metadata = pageMetadata({
  title: 'Cancellation policy',
  description: `How to ask ${SITE.name} to cancel an order or request.`,
  path: '/cancellation-policy'
});

const SECTIONS: PolicySection[] = [
  {
    id: 'requesting-a-cancellation',
    title: 'How to request a cancellation',
    body: (
      <p>
        Send us a message through the <EnquiryLink area="store" />, choosing Store as the subject and saying clearly that you would like to
        cancel. Please contact us as early as you can, since the options may be more limited once an order is being prepared or is on its way.
      </p>
    )
  },
  {
    id: 'identifying-an-order',
    title: 'Information we need',
    body: (
      <>
        <p>So that we can find the right order, please include:</p>
        <ul>
          <li>your order reference;</li>
          <li>the name, email address and telephone number used for the order;</li>
          <li>whether you want to cancel the whole order or particular items;</li>
          <li>a reason, if you are happy to give one.</li>
        </ul>
        <p>We may ask you to confirm these details, so that nobody else can cancel an order on your behalf without your knowledge.</p>
      </>
    )
  },
  {
    id: 'review',
    title: 'How requests are reviewed',
    body: (
      <p>
        A member of the URJ team checks each request against the current status of the order, any arrangements already agreed with you and the
        law that applies. Sending a request does not cancel an order by itself.
      </p>
    )
  },
  {
    id: 'confirmation',
    title: 'How you will know it is cancelled',
    body: (
      <p>
        An order is cancelled only when URJ confirms this to you, using the contact details on the order. If a payment has been made, we will
        explain how it will be handled. If the order can no longer be cancelled, we will tell you why and whether the{' '}
        <PolicyLink href="/returns-policy">returns policy</PolicyLink> may help.
      </p>
    )
  },
  {
    id: 'cancellation-by-urj',
    title: 'If we need to cancel',
    body: (
      <p>
        Occasionally we may be unable to go ahead with an order, for example because an item is unavailable or a published detail was wrong.
        If so, we will contact you to explain.
      </p>
    )
  },
  {
    id: 'hotels-and-apartments',
    title: 'Hotels and Apartments',
    body: (
      <p>
        Where a Hotels or Apartments page accepts reservation requests, a request is not a booking and no payment is taken. Quote its reference to withdraw
        it. The terms of a confirmed stay, including cancellation, are those URJ gives you directly. For any question about Hotels or
        Apartments, please use the <EnquiryLink />.
      </p>
    )
  },
  {
    id: 'your-rights',
    title: 'Your rights',
    body: <p>This policy describes our process. It is not intended to limit any rights the law gives you.</p>
  }
];

export default function CancellationPolicyPage() {
  return (
    <PolicyPageShell
      title="Cancellation policy"
      path="/cancellation-policy"
      intro="Plans change. This page explains how to ask URJ to cancel an order, what we need from you and how a cancellation is confirmed."
      sections={SECTIONS}
    />
  );
}
