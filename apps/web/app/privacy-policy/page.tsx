import type { Metadata } from 'next';
import { EMAILJS } from '@/lib/deployment';
import { EnquiryLink, PolicyPageShell, type PolicySection } from '@/components/policy/PolicyPageShell';
import { pageMetadata } from '@/lib/seo';
import { SITE } from '@/lib/site';
import { getSiteDetails } from '@/lib/siteDetails';

export const metadata: Metadata = pageMetadata({
  title: 'Privacy policy',
  description: `How ${SITE.name} collects, uses and looks after personal information on this website.`,
  path: '/privacy-policy'
});

const sections = (onlinePayment: boolean, orderEmails: boolean): PolicySection[] => [
  {
    id: 'information-we-collect',
    title: 'Information we collect',
    body: (
      <>
        <p>We collect the information you choose to give us, together with a small amount needed to run the website.</p>
        <ul>
          <li>
            <strong className="text-ink">Enquiries:</strong> your name, email address, the subject and content of your message, and your
            telephone number if you provide one.
          </li>
          <li>
            <strong className="text-ink">Store orders, where online ordering is offered:</strong> your name, email address, telephone
            number, the items requested, your preference for delivery or collection, a delivery address where one is needed, and any notes
            you add.
          </li>
          <li>
            <strong className="text-ink">Hotel and apartment reservation requests, where they are offered:</strong> your name, email
            address, telephone number, stay dates, number of guests, accommodation preference and any additional requests you add.
          </li>
          <li>
            <strong className="text-ink">Technical information:</strong> details such as your IP address, which help us keep the website
            working and limit misuse.
          </li>
        </ul>
        <p>
          {onlinePayment
            ? 'Payments are made on the secure page of our payment provider, Paystack. We receive the result, the amount and the type of payment used, but never your full card number or mobile money PIN.'
            : 'This website does not take card or bank details.'}{' '}
          Please do not include card or bank details, or other sensitive information, in a message.
        </p>
      </>
    )
  },
  {
    id: 'why-we-collect-it',
    title: 'Why we collect it',
    body: (
      <>
        <p>We ask for personal information so that we can:</p>
        <ul>
          <li>understand and reply to your enquiry;</li>
          <li>review, arrange and keep a record of an order or request;</li>
          <li>deal with questions about returns, cancellations or service;</li>
          <li>protect the website, our customers and our business from misuse;</li>
          <li>meet legal obligations that apply to us.</li>
        </ul>
      </>
    )
  },
  {
    id: 'how-we-use-it',
    title: 'How we use it',
    body: (
      <>
        <p>
          Your information is used for the purpose you gave it and for closely related administration, such as finding your earlier messages
          when you contact us again. An enquiry does not sign you up to marketing.
        </p>
      </>
    )
  },
  {
    id: 'security',
    title: 'How we protect it',
    body: (
      <p>
        {EMAILJS
          ? 'Enquiries are sent to a URJ mailbox, which the URJ team uses to read and answer them.'
          : 'Enquiries and orders are stored in a system that requires staff to sign in, and access depends on a person’s role.'}{' '}
        We take
        reasonable care to prevent loss, misuse and unauthorised access. No website or method of transmission is completely secure, so we
        cannot promise absolute security.
      </p>
    )
  },
  {
    id: 'service-providers',
    title: 'Service providers and disclosure',
    body: (
      <>
        <p>
          We may rely on other organisations to help us operate, for example to host the website and its database. Where they handle
          personal information, it is so that they can provide that service to us.
          {EMAILJS ? ' Enquiries sent through this website are delivered to us by an email delivery service, EmailJS.' : ''}
          {onlinePayment ? ' When you pay online, we send Paystack your email address, the amount and your order reference so that it can process the payment.' : ''}
          {orderEmails ? ' Emails about your order, enquiry or reservation request are sent for us by an email delivery service, Resend, which receives your contact details and the content of the email.' : ''}
        </p>
        <p>
          We may also share information where the law requires it, or where it is reasonably needed to protect people, property or legal
          rights. Because URJ intends to work internationally, information may be handled in a country other than your own.
        </p>
      </>
    )
  },
  {
    id: 'cookies',
    title: 'Cookies and similar technologies',
    body: (
      <>
        <p>This website uses cookies only where they are needed for something you have asked it to do:</p>
        <ul>
          <li>remembering the contents of your Store basket and the prices you last saw, where online ordering is offered;</li>
          <li>letting your browser open the confirmation page of an order or reservation request you submitted;</li>
          <li>keeping authorised staff signed in to the administration area.</li>
        </ul>
        <p>
          We do not use advertising or analytics cookies. You can remove or block cookies in your browser settings, although the features
          above may then stop working.
        </p>
      </>
    )
  },
  {
    id: 'retention',
    title: 'How long we keep it',
    body: (
      <p>
        We aim to keep personal information only for as long as it is needed for the purpose it was collected, including any related
        record-keeping, dispute or legal requirement. What is appropriate depends on the type of information and why we hold it.
      </p>
    )
  },
  {
    id: 'privacy-enquiries',
    title: 'Privacy questions and requests',
    body: (
      <p>
        To ask what information we hold about you, to request a correction or deletion, or to raise a concern, please use the{' '}
        <EnquiryLink /> and mention that your message is about privacy. We may need to confirm your identity before acting on a request. The
        options available to you may depend on the law that applies where you live.
      </p>
    )
  },
  {
    id: 'changes',
    title: 'Changes to this policy',
    body: <p>We may update this policy as our services change. Please check this page for the latest wording.</p>
  }
];

export default async function PrivacyPolicyPage() {
  const { onlinePaymentOpen, orderEmailsOpen } = await getSiteDetails();
  return (
    <PolicyPageShell
      title="Privacy policy"
      path="/privacy-policy"
      intro={`This policy explains what personal information ${SITE.name} (${SITE.abbreviation}) collects through this website, why we collect it and how to contact us about it.`}
      sections={sections(onlinePaymentOpen, orderEmailsOpen)}
    />
  );
}
