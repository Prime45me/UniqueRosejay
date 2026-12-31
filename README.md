# Unique RoseJay Enterprises (URJ)

URJ's website: a Store, Hotels and Apartments showcases, customer enquiries, and a protected administration workspace.

## Stack

- Frontend: Next.js, React, TypeScript and Tailwind CSS
- Backend: Node.js, Express and TypeScript
- Database: PostgreSQL
- Architecture: modular monolith

## Getting started

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` and set local values.
3. Run `npm run dev`.
4. Open the frontend at `http://localhost:3000`; check the API at `http://localhost:4000/api/health`.

To design against the demonstration catalogue locally, set `STORE_SHOW_DEMO_PRODUCTS=true` and `STORE_ORDERS_ENABLED=true` in `.env`. Both are off by default, so the Store shows categories and enquiry links only.

For production, follow [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md). Outstanding client decisions are in [docs/CLIENT_REQUIREMENTS.md](./docs/CLIENT_REQUIREMENTS.md).

## Workspaces

- `apps/web`: Next.js public website and administration workspace
- `apps/server`: Express API, migrations and integration suites
- `docs/`: project overview, architecture, API, database, assumptions, decisions and progress

## Status

See [STATUS.md](./STATUS.md). Online payment with Paystack is implemented but works only once a key and the delivery and tax amounts are set; it has been used in test mode only. Hotel and apartment reservation requests are implemented but closed by default (`docs/HOTELS_OPERATIONS.md`, `docs/APARTMENTS_OPERATIONS.md`). Online ordering is closed by default.
