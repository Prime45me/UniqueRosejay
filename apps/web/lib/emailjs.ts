import { EMAILJS } from '@/lib/deployment';
import { SITE } from '@/lib/site';

/** Names match the {{placeholders}} in docs/emailjs-enquiry-template.html. */
export interface EnquiryEmail {
  name: string;
  email: string;
  phone: string;
  category: string;
  message: string;
}

/** Sends one enquiry through EmailJS and returns the HTTP status; only 200 means it was accepted. */
export async function sendEnquiryEmail(enquiry: EnquiryEmail): Promise<number> {
  if (!EMAILJS) return 503;
  const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      service_id: EMAILJS.serviceId,
      template_id: EMAILJS.templateId,
      user_id: EMAILJS.publicKey,
      template_params: { ...enquiry, subject: `${SITE.name}: ${enquiry.category} enquiry from ${enquiry.name}` }
    }),
    signal: AbortSignal.timeout(15000)
  });
  return response.status;
}
