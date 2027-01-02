# Hotels operations

Hotel listings and reservation **requests** (Phase 4A). A request is never a booking. Nothing checks availability, holds a room, quotes a price or takes a payment.

## What has to be in place

| Requirement | Effect when missing |
|---|---|
| Migration `0008_hotels.sql` | Public Hotels pages keep their showcase; the admin pages explain that the migration is needed (`503 HOTELS_NOT_INSTALLED`) |
| At least one published hotel | `/hotels` shows the representative showcase |
| Requests opened in admin Settings, or `HOTEL_RESERVATIONS_ENABLED=true` on the API (default `false`) while the switch is unused | Hotel pages offer an enquiry instead; `POST /api/hotel-reservations` returns `403 RESERVATIONS_CLOSED` |

Keep requests closed until URJ has decided the items marked "before requests open" in the Hotels section of `CLIENT_REQUIREMENTS.md`.

## Guest workflow

1. `/hotels` lists published hotels. `/hotels/[slug]` shows the location, description, photographs, accommodation categories and facilities that were recorded; an empty section is left out.
2. `/hotels/[slug]/reserve` takes the accommodation choice (or "No preference"), dates, guests, contact details and additional requests.
3. `/hotels/reservations/[reference]` shows the reference, the status and what was asked for. It opens only in the browser that sent the request.

## Administrator workflow

`hotels:read` (every administrator) reads hotels and requests, including guest contact details. `hotels:manage` (only `super_admin`) makes every change.

- **Hotels** (`/admin/hotels`): a new hotel is a draft. Publishing needs a location, summary and description; the database enforces this too. Hotels are unpublished, not deleted.
- **Categories:** capacity stays empty until it is confirmed. A category with requests can be hidden but not deleted.
- **Photographs:** JPEG, PNG or WebP up to 5 MB, stored like product images. Each is **illustrative** unless the administrator ticks "This photograph shows this hotel"; guests see an "Illustrative image" label on the others.
- **Requests** (`/admin/hotels/reservations`): search by reference, name, email, phone or hotel; filter by status, hotel and stay dates.

| From | To |
|---|---|
| New request (`REQUESTED`) | In review, Confirmed, Declined, Cancelled |
| In review (`IN_REVIEW`) | Confirmed, Declined, Cancelled |
| Confirmed (`CONFIRMED`) | Cancelled |
| Declined, Cancelled | Final |

Confirming records a decision made by staff. Check the room and tell the guest first.

## Rules the API enforces

- Real calendar dates; check-out after check-in; check-in not before today (UTC).
- Technical limits against typing mistakes, **not** URJ policy: check-in within two years, at most 365 nights and 50 guests.
- Guests within the category's capacity when one is recorded.
- One open request per hotel, category, dates and email. Repeating a submission returns the first request.
- Ten valid submissions per 15 minutes from one address.

## Notifications

The bell in the admin area counts new reservation requests and enquiries. Once email is set up, the guest is emailed about a new request and each decision (not when a review starts), and staff about each new request. See "Order emails" in `STORE_OPERATIONS.md`. No SMS is sent.

## Audit

Every administrator change is recorded (`hotel.*`, `reservation.*`). Guest contact details and the text of notes are never copied into the audit log.
