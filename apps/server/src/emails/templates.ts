import { env } from '../config/env.js';
import type { OrderEmailType } from './outbox.js';

/* The wording and layout of order, enquiry and reservation emails. Every value from a customer or the catalogue is escaped. */

export interface EmailOrder {
  reference: string;
  payment_status: string;
  currency: string;
  items_subtotal: string;
  fulfilment_charge: string | null;
  tax_amount: string | null;
  total: string;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  fulfilment_label: string;
  address_line1: string | null;
  address_line2: string | null;
  locality: string | null;
  administrative_area: string | null;
  postal_code: string | null;
  country_code: string | null;
  customer_notes: string | null;
  /** Payments taken in Paystack's test mode, so nobody mistakes them for real money. */
  is_test: boolean;
  items: { name: string; options: Record<string, string>; quantity: number; total: string }[];
}

const escape = (value: string) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const amount = (value: string, currency: string) =>
  `${currency.trim()} ${Number(value).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const page = (subject: string, heading: string, content: string) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f5f2ee;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#1c1a18">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e4ded6"><tr><td style="padding:28px 24px">
<p style="margin:0 0 20px;font-family:Georgia,serif;font-size:18px;font-weight:bold">Unique RoseJay Enterprises</p>
<h1 style="margin:0 0 14px;font-family:Georgia,serif;font-size:24px;line-height:1.25">${escape(heading)}</h1>
${content}
</td></tr></table></td></tr></table></body></html>`;
const button = (link: string, label: string) =>
  `<p style="margin:22px 0 0"><a href="${escape(link)}" style="display:inline-block;padding:11px 20px;background:#1c1a18;color:#ffffff;text-decoration:none">${label}</a></p>`;

/** Only a plain name is repeated to a customer, so the form cannot be used to send someone else a message. */
function greeting(name: string) {
  const plain = name.trim();
  return /^[\p{L}\p{M}'’. -]{1,60}$/u.test(plain) && !/\.\S/.test(plain) ? `Hello ${plain.split(/\s+/)[0]},` : 'Hello,';
}

const closingFor = (record: 'order' | 'request' | 'enquiry', canReply: boolean) =>
  canReply ? `Questions? Reply to this email and include your ${record} reference.` : 'This address does not receive replies. Please use the contact page on our website.';

const CUSTOMER: Record<string, (order: EmailOrder) => { subject: string; heading: string; lines: string[] }> = {
  ORDER_RECEIVED: (o) => ({
    subject: `We have received your order request ${o.reference}`,
    heading: 'Order request received',
    lines: ['Thank you. We have received your order request and will contact you about availability, any charges and how to pay.', 'No payment has been taken.']
  }),
  ORDER_PAID: (o) => ({
    subject: `Payment received for order ${o.reference}`,
    heading: 'Payment received',
    lines: ['Thank you. We have received your payment and are preparing your order.', 'We will contact you to arrange delivery or collection.']
  }),
  ORDER_CANCELLED: (o) => ({
    subject: `Your order ${o.reference} has been cancelled`,
    heading: 'Order cancelled',
    lines: [
      'Your order has been cancelled.',
      o.payment_status === 'PAID'
        ? 'You have paid for this order, so we will contact you about your refund.'
        : o.payment_status === 'REFUNDED'
          ? 'Your payment has been refunded.'
          : 'No payment was taken for it.'
    ]
  }),
  ORDER_NOT_PAID: (o) => ({
    subject: `Your order ${o.reference} was not paid and has been cancelled`,
    heading: 'Order not completed',
    lines: ['We did not receive a payment for this order, so it has been cancelled and the items are available to others again.', 'If you still want them, please place a new order.']
  })
};

const STAFF: Record<string, (order: EmailOrder) => { subject: string; heading: string; lines: string[] }> = {
  STAFF_ORDER_RECEIVED: (o) => ({
    subject: `New order request ${o.reference}`,
    heading: 'New order request',
    lines: ['A customer has sent an order request. No payment has been taken. Contact them to confirm it.']
  }),
  STAFF_ORDER_PAID: (o) => ({
    subject: `New paid order ${o.reference}`,
    heading: 'New paid order',
    lines: ['A customer has paid for an order. It is ready for you to confirm and prepare.']
  }),
  STAFF_PAYMENT_CHECK: (o) => ({
    subject: `Check a payment for order ${o.reference}`,
    heading: 'A payment needs checking',
    lines: ['A payment for this order does not match what was expected: it came after the order was cancelled, was a second payment, or was for a different amount.', 'Open the order to see its status history, then check the payment in your Paystack dashboard.']
  })
};

export function renderOrderEmail(type: OrderEmailType, order: EmailOrder, canReply: boolean) {
  const staff = type.startsWith('STAFF_');
  const { subject, heading, lines } = (staff ? STAFF : CUSTOMER)[type](order);
  const intro = [...(staff ? [] : [greeting(order.contact_name)]), ...lines];
  if (order.is_test) intro.push('This was a test payment. No real money was taken.');

  const items = order.items.map((item) => ({
    label: [item.name, ...Object.values(item.options ?? {})].join(', ') + ` × ${item.quantity}`,
    value: amount(item.total, order.currency)
  }));
  const charged = order.fulfilment_charge !== null && order.tax_amount !== null;
  const totals = [
    { label: 'Items', value: amount(order.items_subtotal, order.currency) },
    ...(charged
      ? [
          { label: order.fulfilment_label, value: Number(order.fulfilment_charge) ? amount(order.fulfilment_charge!, order.currency) : 'Free' },
          { label: 'Tax', value: amount(order.tax_amount!, order.currency) },
          { label: 'Total', value: amount(order.total, order.currency) }
        ]
      : [{ label: `${order.fulfilment_label} and tax`, value: 'To be confirmed' }])
  ];
  const customer = staff
    ? [
        ['Name', order.contact_name],
        ['Email', order.contact_email],
        ['Phone', order.contact_phone],
        [order.fulfilment_label, [order.address_line1, order.address_line2, order.locality, order.administrative_area, order.postal_code, order.country_code].filter(Boolean).join(', ') || 'No address needed'],
        ...(order.customer_notes ? [['Instructions', order.customer_notes]] : [])
      ]
    : [];
  const link = staff && env.corsOrigins[0] ? `${env.corsOrigins[0]}/admin/store/orders/${order.reference}` : null;
  const closing = staff ? null : closingFor('order', canReply);

  const row = (label: string, value: string, bold = false) =>
    `<tr><td style="padding:6px 12px 6px 0;${bold ? 'font-weight:bold' : ''}">${escape(label)}</td><td align="right" style="padding:6px 0;white-space:nowrap;${bold ? 'font-weight:bold' : ''}">${escape(value)}</td></tr>`;
  const html = page(subject, heading, `${intro.map((line) => `<p style="margin:0 0 12px">${escape(line)}</p>`).join('\n')}
<p style="margin:18px 0 6px"><strong>Order ${escape(order.reference)}</strong></p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e4ded6;font-size:14px">
${items.map((item) => row(item.label, item.value)).join('\n')}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e4ded6;font-size:14px">
${totals.map((total) => row(total.label, total.value, total.label === 'Total')).join('\n')}
</table>
${customer.length ? `<p style="margin:18px 0 6px"><strong>Customer</strong></p>\n${customer.map(([label, value]) => `<p style="margin:0 0 4px;font-size:14px">${escape(label)}: ${escape(value)}</p>`).join('\n')}` : ''}
${link ? button(link, 'Open the order') : ''}
${closing ? `<p style="margin:22px 0 0;font-size:13px;color:#6b645c">${escape(closing)}</p>` : ''}`);

  const text = [
    'Unique RoseJay Enterprises', '', heading, '', ...intro, '', `Order ${order.reference}`,
    ...[...items, ...totals].map((line) => `${line.label}: ${line.value}`),
    ...(customer.length ? ['', 'Customer', ...customer.map(([label, value]) => `${label}: ${value}`)] : []),
    ...(link ? ['', `Open the order: ${link}`] : []),
    ...(closing ? ['', closing] : [])
  ].join('\n');
  return { subject, html, text };
}

interface Message {
  subject: string;
  heading: string;
  lines: string[];
  title: string;
  details: [string, string][];
  /** Free text, shown to staff only. */
  quote?: string | null;
  link?: { url: string; label: string } | null;
  closing?: string;
}

function renderMessage({ subject, heading, lines, title, details, quote, link, closing }: Message) {
  const html = page(subject, heading, `${lines.map((line) => `<p style="margin:0 0 12px">${escape(line)}</p>`).join('\n')}
<p style="margin:18px 0 6px"><strong>${escape(title)}</strong></p>
${details.map(([label, value]) => `<p style="margin:0 0 4px;font-size:14px">${label}: ${escape(value)}</p>`).join('\n')}
${quote ? `<p style="margin:16px 0 0;padding:14px 16px;background:#f5f2ee;white-space:pre-wrap">${escape(quote)}</p>` : ''}
${link ? button(link.url, link.label) : ''}
${closing ? `<p style="margin:22px 0 0;font-size:13px;color:#6b645c">${escape(closing)}</p>` : ''}`);
  const text = [
    'Unique RoseJay Enterprises', '', heading, '', ...lines, '', title, ...details.map(([label, value]) => `${label}: ${value}`),
    ...(quote ? ['', quote] : []),
    ...(link ? ['', `${link.label}: ${link.url}`] : []),
    ...(closing ? ['', closing] : [])
  ].join('\n');
  return { subject, html, text };
}

const adminLink = (path: string, label: string) => (env.corsOrigins[0] ? { url: `${env.corsOrigins[0]}/admin/${path}`, label } : null);

export interface EmailEnquiry {
  id: string;
  reference: string;
  name: string;
  email: string;
  phone: string | null;
  category: string;
  message: string;
}

/** Tells staff about a new website enquiry. Replying to it writes to the visitor. */
export const renderEnquiryEmail = (enquiry: EmailEnquiry) =>
  renderMessage({
    subject: `New ${enquiry.category === 'General inquiry' ? 'general' : enquiry.category} enquiry ${enquiry.reference}`,
    heading: 'New website enquiry',
    lines: ['Someone has sent an enquiry through the website. Reply to this email to answer them.'],
    title: `Enquiry ${enquiry.reference}`,
    details: [['Name', enquiry.name], ['Email', enquiry.email], ['Phone', enquiry.phone ?? 'Not given']],
    quote: enquiry.message,
    link: adminLink(`enquiries/${enquiry.id}`, 'Open the enquiry')
  });

/** Confirms an enquiry to the visitor. It repeats none of their message, so the form cannot be used to send someone else a message. */
export const renderEnquiryReceivedEmail = (enquiry: EmailEnquiry, canReply: boolean) =>
  renderMessage({
    subject: `We have received your enquiry ${enquiry.reference}`,
    heading: 'We have received your enquiry',
    lines: [greeting(enquiry.name), 'Thank you for contacting us. We have received your enquiry and will reply as soon as we can.', 'If you did not send this enquiry, you can ignore this email.'],
    title: `Enquiry ${enquiry.reference}`,
    details: [['About', enquiry.category === 'General inquiry' ? 'General enquiry' : enquiry.category]],
    closing: closingFor('enquiry', canReply)
  });

export type StayEvent = 'RECEIVED' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED';

export interface EmailStay {
  id: string;
  reference: string;
  listing: string;
  room_type: string | null;
  check_in: string;
  check_out: string;
  guests: number;
  guest_name: string;
  guest_email: string;
  guest_phone: string;
  special_requests: string | null;
}

const GUEST: Record<StayEvent, (reference: string, held: string) => { subject: string; heading: string; lines: string[] }> = {
  RECEIVED: (reference, held) => ({
    subject: `We have received your reservation request ${reference}`,
    heading: 'Reservation request received',
    lines: [
      'Thank you. We have received your request and will contact you about availability, the rate and the terms.',
      `This is not yet a confirmed booking: no ${held} is held for you and no payment has been taken.`
    ]
  }),
  CONFIRMED: (reference) => ({
    subject: `Your stay is confirmed: ${reference}`,
    heading: 'Your stay is confirmed',
    lines: ['We have confirmed this stay. No payment has been taken on our website.']
  }),
  DECLINED: (reference, held) => ({
    subject: `We could not accept your reservation request ${reference}`,
    heading: 'Request not accepted',
    lines: [`We are sorry, but we could not accept this request. No ${held} is held for you.`, 'You are welcome to ask about other dates.']
  }),
  CANCELLED: (reference, held) => ({
    subject: `Your reservation request ${reference} has been cancelled`,
    heading: 'Reservation cancelled',
    lines: [`This reservation has been cancelled. No ${held} is held for you.`, 'Contact us if you did not expect this.']
  })
};

const stayDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** Without `staff`, the guest's email: it repeats none of the free text from the form. */
export function renderStayEmail(owner: 'hotel' | 'apartment', event: StayEvent, staff: boolean, stay: EmailStay, canReply: boolean) {
  const details: [string, string][] = [
    [owner === 'hotel' ? 'Hotel' : 'Apartment', stay.listing],
    ...(owner === 'hotel' ? [['Accommodation', stay.room_type ?? 'No preference'] as [string, string]] : []),
    ['Check-in', stayDate(stay.check_in)],
    ['Check-out', stayDate(stay.check_out)],
    ['Guests', String(stay.guests)]
  ];
  const title = `Request ${stay.reference}`;
  if (staff) {
    return renderMessage({
      subject: `New ${owner} reservation request ${stay.reference}`,
      heading: `New ${owner} reservation request`,
      lines: ['A guest has asked about a stay. Nothing is booked yet. Check availability, then contact them. Replying to this email writes to the guest.'],
      title,
      details: [...details, ['Name', stay.guest_name], ['Email', stay.guest_email], ['Phone', stay.guest_phone]],
      quote: stay.special_requests,
      link: adminLink(`${owner}s/reservations/${stay.id}`, 'Open the request')
    });
  }
  const { lines, ...rest } = GUEST[event](stay.reference, owner === 'hotel' ? 'room' : 'apartment');
  return renderMessage({ ...rest, lines: [greeting(stay.guest_name), ...lines], title, details, closing: closingFor('request', canReply) });
}

/** The link signs nobody in: it only opens the form for choosing a new password. */
export const renderPasswordResetEmail = (email: string, url: string, minutes: number) =>
  renderMessage({
    subject: 'Reset your URJ admin password',
    heading: 'Reset your password',
    lines: ['Someone asked to reset the password for this administrator account. If it was you, choose a new password with the button below.', `The link works once and expires in ${minutes} minutes.`],
    title: 'Administrator account',
    details: [['Email', email]],
    link: { url, label: 'Choose a new password' },
    closing: 'If you did not ask for this, ignore this email. Your password has not changed. Never share this link.'
  });

export const renderPasswordChangedEmail = (email: string) =>
  renderMessage({
    subject: 'Your URJ admin password was changed',
    heading: 'Your password was changed',
    lines: ['The password for this administrator account was changed with an emailed link. You have been signed out on every device.'],
    title: 'Administrator account',
    details: [['Email', email]],
    link: adminLink('login', 'Sign in'),
    closing: 'If this was not you, tell a super administrator at once and secure your email account.'
  });
