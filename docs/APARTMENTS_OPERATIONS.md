# Apartments operations

Apartment listings and reservation **requests** (Phase 4B). A request is never a booking. Nothing checks availability, holds an apartment, quotes a price or takes a payment. Apartments share their request, photograph and administration code with Hotels (`docs/HOTELS_OPERATIONS.md`).

## What has to be in place

| Requirement | Effect when missing |
|---|---|
| Migration `0009_apartments.sql` | Public Apartments pages keep their showcase; the admin pages explain that the migration is needed (`503 APARTMENTS_NOT_INSTALLED`) |
| At least one published apartment | `/apartments` shows the representative showcase |
| Requests opened in admin Settings, or `APARTMENT_RESERVATIONS_ENABLED=true` on the API (default `false`) while the switch is unused | Apartment pages offer an enquiry instead; `POST /api/apartment-reservations` returns `403 RESERVATIONS_CLOSED` |

Keep requests closed until URJ has decided the items marked "before requests open" in the Apartments section of `CLIENT_REQUIREMENTS.md`.

## The occupancy statement

URJ advised that every apartment is occupied, and the site says so.

| State | `/apartments` |
|---|---|
| Nothing published | Showcase and occupancy statement |
| Apartments published, requests closed | Real apartments, with the occupancy statement and "not a list of vacancies" |
| Apartments published, requests open | Real apartments; the statement is not shown |

The Apartments text on the home page is fixed and still says that all apartments are occupied. Change it when URJ opens requests.

## Guest workflow

1. `/apartments` lists published apartments. `/apartments/[slug]` shows the location, description, photographs, type, bedrooms, bathrooms, capacity, facilities and other details that were recorded; anything not recorded is left out.
2. `/apartments/[slug]/reserve` takes dates, guests, contact details and additional requests.
3. `/apartments/reservations/[reference]` shows the reference (`URJ-AR-…`), the status and what was asked for. It opens only in the browser that sent the request. No email is sent.

## Administrator workflow

`apartments:read` (every administrator) reads apartments and requests, including guest contact details. `apartments:manage` (only `super_admin`) makes every change.

- **Apartments** (`/admin/apartments`): a new apartment is a draft. Publishing needs a location, summary and description; the database enforces this too. Apartments are unpublished, not deleted.
- **Property details:** leave a detail empty until URJ has verified it. Zero bedrooms means a studio.
- **Photographs:** JPEG, PNG or WebP up to 5 MB. The first is the cover. Each is **illustrative** unless the administrator ticks "This photograph shows this apartment"; guests see an "Illustrative image" label on the others.
- **Requests** (`/admin/apartments/reservations`): search by reference, name, email, phone or apartment; filter by status, apartment and stay dates.

Statuses and their order are the same as for Hotels: New, In review, Confirmed, Declined, Cancelled. Confirming records a decision made by staff; the admin page says that availability was not checked by the system.

## Rules the API enforces

- Real calendar dates; check-out after check-in; check-in not before today (UTC).
- Technical limits against typing mistakes, **not** URJ policy: check-in within two years, at most 365 nights and 50 guests.
- Guests within the apartment's capacity when one is recorded.
- One open request per apartment, dates and email. Repeating a submission returns the first request.
- Ten valid submissions per 15 minutes from one address, counted apart from Hotels.

## Notifications

The bell in the admin area counts new apartment requests separately from hotel requests and enquiries, without guest details, and links to the request list. New requests and decisions are also written to the shared `notification_outbox` (`APARTMENT_RESERVATION_*`) as `NOT_CONFIGURED`. No email or SMS is sent.

## Audit

Every administrator change is recorded (`apartment.*`, `apartment_reservation.*`). Guest contact details and the text of notes are never copied into the audit log.
