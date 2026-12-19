# Maharat

Maharat is the local foundation for an original Arabic/English one-to-one tutoring marketplace. It includes the workspace, bilingual landing page, secured NestJS API, normalized PostgreSQL/Prisma model with migrations, session authentication, booking with a development payment mock, and student, tutor and admin dashboards backed by live database data.

## Prerequisites

- Node.js 22 LTS and npm 10+
- Docker Desktop with Docker Compose, or PostgreSQL 17 available locally

On Windows PowerShell systems that block `npm.ps1`, use `npm.cmd` in the commands below.

## Start locally

1. Copy `.env.example` to `.env` and to `apps/api/.env`. The checked-in values are local-only examples; do not reuse them outside development.
2. Install packages: `npm.cmd install`.
3. Start PostgreSQL with Docker: `npm.cmd run db:up`. If Docker is unavailable, use the workspace-local PostgreSQL 17 runtime: `npm.cmd run db:local` and keep that terminal open.
4. Apply the migration: `npm.cmd run db:migrate`.
5. Seed roles and reference languages: `npm.cmd run db:seed`.
6. Start both apps: `npm.cmd run dev`.

For a fresh local machine without Docker, `npm.cmd run dev:all` starts the embedded PostgreSQL runtime and both applications together. The database files remain under the ignored `data/postgres` directory.

Local URLs:

- Web: <http://localhost:3000>
- Arabic layout: <http://localhost:3000/?lang=ar>
- API health: <http://localhost:4000/api/health>
- Swagger/OpenAPI: <http://localhost:4000/api/docs>
- Login: <http://localhost:3000/login>
- Create a real local booking: <http://localhost:3000/book>
- Student dashboard: <http://localhost:3000/student>
- Tutor dashboard: <http://localhost:3000/tutor>
- Admin dashboard: <http://localhost:3000/admin>

The API binds to `127.0.0.1`; PostgreSQL is also published to localhost only. Docker data persists in the named `maharat_postgres_data` volume. `docker compose down` stops services without deleting the volume.

## Development commands

```text
npm.cmd run build
npm.cmd run typecheck
npm.cmd test
npm.cmd run db:generate
npm.cmd run db:migrate
npm.cmd run db:seed
npm.cmd run db:seed:fake   # 12 fake tutors with 2-3 courses each, 30 fake students and their bookings/reviews (@fake.maharat.local, password Demo123!); re-runnable
npm.cmd run db:studio
npm.cmd run test:workflow
```

Prisma migrations live in `apps/api/prisma/migrations`. The initial SQL enables `btree_gist`, then enforces non-overlapping `PENDING_PAYMENT` and `CONFIRMED` bookings for both parties. Do not replace these constraints with frontend-only checks.

## Current scope and safety

No real payments, payouts, document uploads, video calls, mail, or hosting are configured. Payment capture is an explicitly labelled local development mock. The idempotent seed creates these development-only accounts, all with password `Demo123!`:

- `student@maharat.local`
- `student2@maharat.local` (authorization/concurrency testing)
- `tutor@maharat.local`
- `admin@maharat.local`
- `applicant.ar@maharat.local` and `applicant.en@maharat.local` (tutor applicants waiting in the admin review queue)

The seed creates each applicant’s application once and never resets an admin decision on re-seeding.

Passwords are stored as Argon2id hashes. Demo users are not created when `NODE_ENV=production`. Sessions use opaque random HttpOnly cookies, mutating endpoints require a matching CSRF token, and backend role/ownership guards deny access by default.

## Dashboard features

- **Student:** upcoming and past lessons, learning hours, next lesson, and cancellation of lessons that have not started (full mock refund).
- **Tutor:** today’s lessons, active students, monthly earnings after commission, profile-completeness checklist, and marking a lesson complete after it ends.
- **Admin:** an overview plus dedicated pages:
  - `/admin/applications`: approve or reject tutor applications; approval grants the Tutor role and lists the tutor publicly.
  - `/admin/users`: search and filter accounts; suspend or reactivate non-admin accounts. Suspension revokes all sessions immediately and blocks sign-in.
  - `/admin/bookings`: every booking with payment and commission, filters and search, plus cancel/refund and complete actions.
  - `/admin/activity`: the paginated audit log (sign-ins, bookings, applications, account changes).

`npm.cmd run test:workflow` exercises these flows against a running API (set `API_URL` to target a different port). It creates and removes its own applicant fixture and releases the booking slot it uses, so it can be re-run immediately.

See [the architecture notes](docs/architecture.md) for service boundaries, booking concurrency rules and the ER diagram.
