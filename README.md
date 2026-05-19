# Stokkings

> Digital stokvel platform for SA savings groups.

[![CI](https://github.com/OliEveritt/Stokkings/actions/workflows/ci.yml/badge.svg)](https://github.com/OliEveritt/Stokkings/actions/workflows/ci.yml)
[![Coverage](https://img.shields.io/endpoint?url=https://gist.githubusercontent.com/OliEveritt/5c9fa4d77dad8cb00589bcadf1f84522/raw/stokkings-coverage.json)](https://github.com/OliEveritt/Stokkings/actions/workflows/ci.yml)
[![Next.js](https://img.shields.io/badge/Next.js-15-black?logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?logo=typescript)](https://www.typescriptlang.org/)
[![Firebase](https://img.shields.io/badge/Firebase-12-orange?logo=firebase)](https://firebase.google.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-3-38bdf8?logo=tailwindcss)](https://tailwindcss.com/)

Manage contributions, payouts, and meetings for South African stokvels in one place. Built for treasurers and members who want transparency without spreadsheets.

---

## Features

- **Group management** — create groups, invite members via code, assign roles (admin, treasurer, member)
- **Contributions** — track monthly contributions per member with status (pending, confirmed, missed)
- **Payouts** — schedule, order, and disburse payouts in rotation
- **Meetings** — schedule meetings, record minutes, notify members
- **Analytics** — savings growth projections, compliance reports, payout history
- **Live rates** — South African repo and prime rates from the SARB feed
- **Exports** — CSV and PDF for compliance, contributions, and payout reports

---

## Screenshots

<!-- TODO: drop PNGs into docs/screenshots/ and update these paths -->

| Dashboard | Contributions | Projections |
| --- | --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Contributions](docs/screenshots/contributions.png) | ![Projections](docs/screenshots/projections.png) |

---

## Tech Stack

| Layer | Tech |
| --- | --- |
| Framework | Next.js 15 (App Router, React 19) |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Database | Firebase Firestore |
| Auth | Firebase Authentication |
| Payments | Stripe |
| Charts | Recharts |
| Testing | Vitest, Testing Library, Playwright |
| Deployment | Azure App Service |

---

## Getting Started

### Prerequisites

- Node.js 20+
- A Firebase project (Firestore + Authentication enabled)
- A Stripe account (test keys are fine for development)
- An API Ninjas key for SA interest rates

### Setup

```bash
git clone https://github.com/OliEveritt/Stokkings.git
cd Stokkings
npm install
```

Create a `.env.local` file in the root:

```bash
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
NEXT_PUBLIC_BASE_URL=http://localhost:3000

FIREBASE_ADMIN_PROJECT_ID=
FIREBASE_ADMIN_CLIENT_EMAIL=
FIREBASE_ADMIN_PRIVATE_KEY=

STRIPE_SECRET_KEY=
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=

API_NINJAS_KEY=
```

Then run:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Scripts

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm run start` | Run the production build |
| `npm run lint` | ESLint |
| `npm run test` | Run unit and integration tests |
| `npm run test:watch` | Vitest in watch mode |
| `npm run test:coverage` | Generate coverage report (HTML at `coverage/index.html`) |

---

## Project Structure

```
src/
├── app/              Next.js App Router (pages, layouts, API routes)
├── components/       React components (forms, charts, layout, UI primitives)
├── context/          React context providers (auth, group)
├── hooks/            Reusable hooks
├── lib/              Firebase setup, SARB client, utilities
├── repositories/     Firestore data access
├── services/         Business logic (analytics, payouts, rates, notifications)
└── validators/       Input validation
tests/
├── unit/             Vitest unit tests
├── integration/      Integration tests
└── e2e/              Playwright end-to-end tests
docs/                 Sprint docs, architecture diagrams, meeting minutes
```

---

## Testing

```bash
npm run test            # all unit + integration tests
npm run test:coverage   # with coverage report
```

Coverage scope is configured in [vitest.config.ts](vitest.config.ts) to focus on business logic (`services`, `repositories`, `validators`, `lib`) — UI pages and API routes are exercised by Playwright e2e tests.

---

## Deployment

The app is built for Azure App Service. CI runs on every push to `main` and `develop`; the main workflow at [.github/workflows/main_stokkings.yml](.github/workflows/main_stokkings.yml) deploys on merge to `main`.

---

## Contributing

This is a university project. Issues and pull requests use the templates in [.github/](.github/). See:

- [Bug report template](.github/ISSUE_TEMPLATE/bug-report.md)
- [User story template](.github/ISSUE_TEMPLATE/user-story.md)
- [Pull request template](.github/pull_request_template.md)

---

## Database Status

Azure SQL free tier limit reached April 2026. Database auto-resumes 1 May 2026. The first user to sign up after that date becomes Admin automatically.
