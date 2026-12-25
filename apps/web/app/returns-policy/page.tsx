import type { Metadata } from 'next';
import { EnquiryLink, PolicyLink, PolicyPageShell, type PolicySection } from '@/components/policy/PolicyPageShell';
import { pageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';

export const metadata: Metadata = pageMetadata({
  title: 'Returns policy',
  description: `How to raise a return enquiry with the ${SITE.name} Store and how requests are assessed.`,
  path: '/returns-policy'
});

const SECTIONS: PolicySection[] = [
  {
    id: 'raising-a-return',
    title: 'How to raise a return',
    body: (
      <>
        <p>
          Send us a message through the <EnquiryLink area="store" />, choosing Store as the subject and saying that it is about a return.
          Please contact us as soon as you notice a problem.
        </p>
        <p>Please wait for our reply before sending or bringing anything back, so that we can agree the right arrangements with you.</p>
      </>
    )
  },
  {
    id: 'information-needed',
    title: 'What to tell us',
    body: (
      <>
        <p>These details help us find your purchase and understand the request:</p>
        <ul>
          <li>your order reference, or other proof of purchase;</li>
          <li>the name and contact details used for the order;</li>
          <li>the item concerned, including its size, colour or model;</li>
          <li>when you received it;</li>
          <li>why you would like to return it, and the outcome you are hoping for.</li>
        </ul>
      </>
    )
  },
  {
    id: 'condition',
    title: 'Product condition and supporting information',
    body: (
      <>
        <p>
          Please keep the item in the condition you received it, with its packaging, labels, accessories and documents, while we look into
          your request. If an appliance appears faulty, stop using it.
        </p>
        <p>
          We may ask for photographs or a short description of a fault, damage or an incorrect item, and we may need to inspect the product.
          The nature of the item, including hygiene considerations, can form part of the assessment.
        </p>
      </>
    )
  },
  {
    id: 'assessment',
    title: 'How requests are assessed',
    body: (
      <p>
        Each request is considered individually, based on the information provided, the condition of the item, any terms agreed when you
        bought it and the law that applies. Contacting us, or receiving a reference number, does not mean that a return has been accepted.
      </p>
    )
  },
  {
    id: 'decision',
    title: 'How we tell you the outcome',
    body: (
      <p>
        We will reply using the contact details you gave us. If a return is accepted, we will explain the next steps, how the item should be
        returned and the outcome available to you. If it is not, we will explain why, and you may send us any further information you would
        like us to consider.
      </p>
    )
  },
  {
    id: 'your-rights',
    title: 'Your rights',
    body: (
      <p>
        This policy describes our process. It is not intended to limit any rights the law gives you. If you would like to stop an order before
        you receive it, please see the <PolicyLink href="/cancellation-policy">cancellation policy</PolicyLink>.
      </p>
    )
  }
];

export default function ReturnsPolicyPage() {
  return (
    <PolicyPageShell
      title="Returns policy"
      path="/returns-policy"
      intro="If something you bought from the URJ Store is not right, please tell us. This page explains what to send us and how we consider a return."
      sections={SECTIONS}
    />
  );
}
