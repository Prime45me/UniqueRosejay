# What URJ still needs to supply or approve

Internal document. The public site does not mention these gaps; it leaves unconfirmed facts out.

## Needed before launch

| Item | Why | Where it goes |
|---|---|---|
| **Policy review and approval** | The Privacy, Terms, Returns and Cancellation pages are conservative **first drafts**. They have not been approved by URJ or checked by a lawyer. | `apps/web/app/*-policy`, `terms-and-conditions` |
| **Rights to 14 photographs** | The original `public/images/urj/*.jpg` files have no licence record (`docs/ASSET_ATTRIBUTION.md`). Confirm the rights in writing or replace them. | `public/images/urj` |
| **Email, telephone, address** | None has been confirmed, so the site offers only the enquiry form. | `CONTACT` in `apps/web/lib/site.ts` |
| **Who answers enquiries** | No email is sent. Someone must check **Admin → Enquiries** regularly. | Operations |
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
7. **Payment:** provider, methods, currency, and whether payment is taken before or after an order is confirmed. Nothing is integrated.
8. **Order handling:** who reviews requests, how customers are contacted, and an email provider if automatic messages are wanted.
9. **Approved** terms, returns and cancellation policies.

Then follow "Opening online orders" in `docs/DEPLOYMENT.md`.

## Hotels

Current copy describes a style of stay and uses representative photographs. To present real hotels: names, locations, photographs (including drone photography: set `aerial` in `lib/demo/stays.ts`), rooms, facilities, dining, events, contact details, and how bookings will be handled.

## Apartments

The site states that all apartments are fully occupied, as advised by the client. To change this: real photographs, locations, layouts, terms, and who confirms availability. Tell the developer when occupancy changes, because the statement is fixed text.

## Changes already made on reasonable assumptions

- Fictional hotel and apartment details (room sizes, amenities, locations, offers) were removed. "The Courtyard", "The Harbour", "Skyline", "Oak Loft" and "Garden" are theme names, not URJ properties.
- Category names come from the confirmed Store scope; category photographs are illustrative.
