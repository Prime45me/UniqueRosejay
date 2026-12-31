# Confirmed Requirements and Open Decisions

This list separates what the client has confirmed from matters still awaiting a business decision. Do not treat unresolved items as approved assumptions.

## Confirmed by the client

- Business name: **Unique RoseJay Enterprises (URJ)**.
- The platform has one main website and distinct business sections.
- Administration is centralized; administrators manage the business areas.
- The business intends to operate internationally.
- Retail scope is a broader Store / E-commerce catalog, including clothing, dresses, bags, shoes, wigs, ice chests, refrigerators, washing machines and future categories.

## Still unresolved

- Launch markets, initial country rollout and localization/language requirements.
- Legal entity and operating arrangements in each market.
- Hotel and apartment ownership, management and contracting model.
- Accommodation reservation approval policy and who is responsible for confirming inventory.
- Hotel and apartment pricing, rate rules, cancellation/refund terms and guest limits.
- Whether apartments support short-term rentals, long-term rentals or both.
- Payment providers, supported payment methods, settlement currencies and whether payment is in full, deposit or on arrival.
- International tax, customs, duties, foreign-exchange and regulatory responsibilities.
- Store shipping coverage, carriers, shipping rates, delivery timelines, pickup availability and returns policy.
- Store inventory, product variations, actual products, prices, currencies and catalog/category ownership.
- Guest checkout versus required customer accounts.
- Customer account profile and identity requirements.
- Exact staff roles, permissions, approval responsibilities and whether separate staff manage different sections. Centralized administration is confirmed; role granularity is not.
- Brand assets, approved logo, palette, typography, marketing copy and contact details.
- File storage provider and upload policy.
- Production hosting, database provider, backup and operational requirements.

## Temporary implementation boundaries

- Do not implement international payment processing until provider and business rules are approved.
- Never infer currency from `$`, a country, locale or property location. Any display-only demo content must be clearly marked and must not imply actual rates or inventory.
- Do not claim hotel or apartment availability without authoritative inventory checks.
- Do not define staff roles or permissions that the client has not approved.
- Keep category, address, country and shipping structures extensible while the client resolves policies.

## Phase 2 expansion — decisions required (2026-11-26)

Raised by `docs/PHASE_2A_ASSESSMENT.md` §9. Not answered, so not implemented as policy.

**Superseded 2026-12-23** by the representative showcases described in `docs/CLIENT_REQUIREMENTS.md` (no property-specific facts are shown). Kept for history:

**Reopened for a display-only preview:** the Hotels and Apartments showcases may include property-specific pages and illustrative content. Apartment profiles can demonstrate layouts, interiors, facility and service fields, location context, arrangement categories, and policy questions. These are sample content only; real inventory, verified property facts, rates, terms, and policies remain unresolved. Hotel reservations, apartment requests, enquiry submission or routing, and the other open decisions below remain deferred.

The presentation refinement prioritizes property photography and editorial introductions, with lower-priority sample specifications progressively disclosed. This changes presentation only; search/filter behavior, gallery controls, section links, disabled enquiry previews, and Store workflows remain separate and must continue to work.

- Store: delivery, collection or both; shipping regions and charges; payment provider, methods and timing (at checkout or after approval); tax display; pricing currency or currencies; guest checkout.
- Hotels: verified property information; automatic confirmation or staff approval; whether a submitted request holds the room; payment, deposit, cancellation and refund policy; source of real inventory; enquiry routing and consent.
- Apartments: arrangements offered; minimum stay, deposit, payment and cancellation terms per arrangement; approval process.
- Accounts: email verification requirement and provider; notification channels.

Interim technical defaults (reversible; not business policy):
- Checkout submits an **order request** (`PENDING_REVIEW`); no payment is taken or simulated.
- If hotel or apartment submissions are implemented later, treat them as **requests**, never shown as confirmed until the backend records a confirmation.
- Superseded 2026-12-23: hotel and apartment enquiry pages now submit to the shared enquiry inbox. They state that an enquiry does not reserve anything.

## Store interim technical defaults (Phase 2B, 2026-11-26) — reversible, not business policy

- **Currency:** the main currency is GHS, suggested for every new product (`PRIMARY_CURRENCY` in `apps/web/lib/site.ts`). Existing prices are never converted. Each product carries its own currency; a bag must be single-currency. Demo data uses USD for demonstration only.
- **Payment:** at checkout through Paystack when it is configured (decided by the client on 2026-12-31). Tax is applied to items only, which still needs URJ's confirmation. Otherwise orders are requests (`PENDING_REVIEW`, payment `NOT_REQUESTED`); charges and taxes are stored as unknown (NULL) and shown as "to be confirmed".
- **Fulfilment:** delivery and collection are configurable rows. The demo seed enables both as customer preferences; production enables nothing until URJ decides.
- **Stock:** reserved when an order request is submitted, to prevent overselling. Releasing stock on cancellation belongs to the future admin workflow.
- **Guest orders:** accounts arrive in Phase 2E. A guest can view only their own order, through an HttpOnly access cookie in the browser that submitted it.
- **Limits:** 10 units per line (technical safeguard).
- **Country field:** any ISO country can be entered; this does not imply delivery coverage.
