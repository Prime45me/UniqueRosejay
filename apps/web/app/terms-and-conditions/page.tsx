import type { Metadata } from 'next';
import { EnquiryLink, PolicyLink, PolicyPageShell, type PolicySection } from '@/components/policy/PolicyPageShell';
import { pageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';
import { getSiteDetails } from '@/lib/siteDetails';

export const metadata: Metadata = pageMetadata({
  title: 'Terms and conditions',
  description: `The terms that apply to using the ${SITE.name} website.`,
  path: '/terms-and-conditions'
});

const sections = (onlinePayment: boolean): PolicySection[] => [
  {
    id: 'using-this-website',
    title: 'Using this website',
    body: (
      <>
        <p>You are welcome to browse this website and contact us through it. When you do, please:</p>
        <ul>
          <li>give accurate information and use only contact details you are entitled to use;</li>
          <li>do not attempt to disrupt the website, bypass its security or reach areas meant for staff;</li>
          <li>do not use automated tools to submit messages or orders;</li>
          <li>do not use the website for anything unlawful, misleading or harmful to others.</li>
        </ul>
        <p>We may limit access where the website is being misused.</p>
      </>
    )
  },
  {
    id: 'published-information',
    title: 'Accuracy of published information',
    body: (
      <p>
        We aim to keep the website clear and correct, but information may occasionally be incomplete, out of date or contain a mistake. If a
        detail matters to your decision, please confirm it with us first. We may correct or update content at any time.
      </p>
    )
  },
  {
    id: 'products-and-services',
    title: 'Product and service descriptions',
    body: (
      <>
        <p>
          <strong className="text-ink">Store.</strong> Descriptions and photographs are intended to give a fair impression of a product.
          Colours can look different between screens, and category photographs illustrate a type of product rather than a particular item.
        </p>
        <p>
          <strong className="text-ink">Hotels and Apartments.</strong> Representative or illustrative photography does not show a URJ
          property. The pages are not an offer of a room or a home and do not show availability. Where a Hotels or Apartments page accepts
          reservation requests, a request is not a confirmed booking, holds no room or home and involves no payment. A stay is agreed only when URJ confirms it to
          you.
        </p>
      </>
    )
  },
  {
    id: 'orders',
    title: 'Orders and order confirmation',
    body: (
      <>
        <p>
          Sending an enquiry does not place an order. Where the website allows an order to be submitted, it is received as a request for URJ
          to review.
        </p>
        <p>
          A reference number, or an on-screen message that we have received your request, is not acceptance of an order. An order is
          confirmed only when URJ tells you that it has been accepted. We may be unable to accept a request, for example because an item is
          not available or the information published about it was wrong.
        </p>
        <p>
          See also our <PolicyLink href="/returns-policy">returns policy</PolicyLink> and{' '}
          <PolicyLink href="/cancellation-policy">cancellation policy</PolicyLink>.
        </p>
      </>
    )
  },
  {
    id: 'pricing',
    title: 'Pricing and commercial information',
    body: (
      onlinePayment ? (
        <p>
          Where a price is shown, it is given in the currency stated beside it. Delivery and tax are added at checkout, and you see the full
          amount before you pay. Payment is taken on the secure page of our payment provider, Paystack. Paying does not by itself mean that an
          order has been accepted: if we cannot accept it after you have paid, we will contact you to arrange a refund. An order that is not
          paid within the time shown is cancelled. Where the website sends an order request without payment, any charges and how to pay are
          agreed with you first.
        </p>
      ) : (
      <p>
        Where a price is shown, it is given in the currency stated beside it. Taxes, delivery, collection and any other charges are not
        included unless the page says so. The total amount, how to pay and the arrangements for receiving goods are agreed with you before
        an order is confirmed. This website does not take payment.
      </p>
      )
    )
  },
  {
    id: 'intellectual-property',
    title: 'Intellectual property',
    body: (
      <p>
        The URJ name and the design, text and images on this website may be protected by rights held by URJ or by others. You may view and
        share links to our pages for personal use. Please ask before copying, republishing or using our content commercially.
      </p>
    )
  },
  {
    id: 'availability',
    title: 'Website availability and links',
    body: (
      <p>
        We cannot promise that the website will always be available or free from errors. It may be changed or taken offline for maintenance
        or for reasons outside our control. We are not responsible for the content of other websites that may be linked from ours.
      </p>
    )
  },
  {
    id: 'your-rights',
    title: 'Your rights',
    body: (
      <p>Nothing in these terms is intended to remove or limit rights that the law gives you and that cannot be excluded by agreement.</p>
    )
  },
  {
    id: 'contact-and-disputes',
    title: 'Questions and disputes',
    body: (
      <p>
        If something has gone wrong, please tell us through the <EnquiryLink />, including any reference number and what you would like to
        happen. We would like the opportunity to understand the problem and try to resolve it with you directly.
      </p>
    )
  },
  {
    id: 'changes',
    title: 'Changes to these terms',
    body: <p>We may revise these terms as the website and our services develop. Please check this page for the latest wording.</p>
  }
];

export default async function TermsAndConditionsPage() {
  const { onlinePaymentOpen } = await getSiteDetails();
  return (
    <PolicyPageShell
      title="Terms and conditions"
      path="/terms-and-conditions"
      intro={`These terms explain how you may use the ${SITE.name} (${SITE.abbreviation}) website and what its content does, and does not, commit us to.`}
      sections={sections(onlinePaymentOpen)}
    />
  );
}
