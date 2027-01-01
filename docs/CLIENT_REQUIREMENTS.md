# What URJ still needs to supply or approve

Internal document. The public site does not mention these gaps; it leaves unconfirmed facts out.

## Needed before launch

| Item | Why | Where it goes |
|---|---|---|
| **Policy review and approval** | The Privacy, Terms, Returns and Cancellation pages are conservative **first drafts**. They have not been approved by URJ or checked by a lawyer. | `apps/web/app/*-policy`, `terms-and-conditions` |
| **Rights to 14 photographs** | The original `public/images/urj/*.jpg` files have no licence record (`docs/ASSET_ATTRIBUTION.md`). Confirm the rights in writing or replace them. | `public/images/urj` |
| **Email, telephone, address** | None has been confirmed, so the site offers only the enquiry form. | `CONTACT` in `apps/web/lib/site.ts` |
| **Who answers enquiries** | Enquiries are emailed to the staff alert address in Settings once Resend is set up on the API. Until then, someone must check **Admin → Enquiries** regularly. | Operations |
| **Domain, hosting, database, backups** | Required to deploy. | `docs/DEPLOYMENT.md` |
| **First administrator** | Name and email of the `super_admin`. | `admin:provision:prod` |

### Facts missing from the policy drafts

The drafts deliberately omit these rather than guess. A legal adviser should decide which are needed.

- Legal entity name, registration details and registered address
- Governing law and the countries URJ will sell to
- Privacy contact, legal basis for processing and any registration with a data protection authority
- How long enquiries, orders and administrator records are kept, and who deletes them
- The names and locations of the hosting, database and any other providers
- Return period, eligible and excluded items, return costs, refund method and timing
- Cancellation cut-off, charges and refund rules
- Confirmation that the statements about cookies, order acceptance and pricing match how URJ will operate
- An effective date and the name of the approver

## Needed before purchases can be enabled

Every current product is a demonstration record, hidden from the public site. None may be converted into a real product without real information.

1. **Products:** name, description, category, photographs URJ may use, options (size, colour, shade, length, finish), specifications and care notes.
2. **Prices and currency** for each product and option, and whether prices include tax.
3. **Stock** for each option, and who keeps it up to date.
4. **Selling countries**, delivery areas, carriers, charges and times.
5. **Collection** address, hours and process, if offered.
6. **Tax, customs and duty** responsibilities.
7. **Payment:** Paystack, taken at checkout, is integrated in test mode. Still needed: the approved delivery charge and tax rate, whether tax also applies to delivery, prices in GHS, and Paystack's approval for live payments.
8. **Order handling:** who reviews requests, how customers are contacted, and an email provider if automatic messages are wanted.
9. **Approved** terms, returns and cancellation policies.

Then follow "Opening online orders" in `docs/DEPLOYMENT.md`.

## Hotels

Until a real hotel is published in the admin area, the public page describes a style of stay with representative photographs. Real hotels and reservation requests are managed in the admin area (`docs/HOTELS_OPERATIONS.md`). Requests stay closed until URJ decides the rules below.

To publish a hotel, for each one:

- Verified name, location and description
- Accommodation categories, with the most guests each takes
- Facilities and services that exist today
- Photographs of the property; the drone photography is still pending

Before requests open (`HOTEL_RESERVATIONS_ENABLED`):

- Who answers requests, how quickly, and by which channel
- Whether staff confirm every stay (assumed), and whether a request holds a room meanwhile (assumed: it does not)
- Rates, taxes, deposit, payment, cancellation and refund terms, and how guests receive them
- Where room availability is recorded
- Shortest and longest stay, guest limits, children, and how far ahead guests may ask
- Check-in and check-out times, and the time zone that decides "today" (UTC is used now)
- An email or SMS provider, if guests or staff should be notified
- How long guest details are kept

## Apartments

The site states that all apartments are fully occupied, as advised by the client. Until a real apartment is published in the admin area, the public page shows representative interiors. Real apartments and reservation requests are managed in the admin area (`docs/APARTMENTS_OPERATIONS.md`).

To publish an apartment, for each one:

- Verified name, location and description
- Type, bedrooms, bathrooms and the most guests it takes
- Facilities that exist today, and any other facts guests should know
- Photographs of the apartment itself

Before requests open (`APARTMENT_RESERVATIONS_ENABLED`):

- Confirmation that apartments are no longer all occupied. The Apartments page drops its statement when requests open, but the home page text is fixed: tell the developer
- Short stays, long lets or both; shortest and longest stay
- Who answers requests, how quickly, and who confirms that an apartment is free
- Rates, deposit, payment, cancellation and refund terms, and how guests receive them
- Guest limits, children, and how far ahead guests may ask
- Check-in and check-out times, and the time zone that decides "today" (UTC is used now)
- How long guest details are kept

## Changes already made on reasonable assumptions

- Fictional hotel and apartment details (room sizes, amenities, locations, offers) were removed. "The Courtyard", "The Harbour", "Skyline", "Oak Loft" and "Garden" are theme names, not URJ properties.
- Category names come from the confirmed Store scope; category photographs are illustrative.
