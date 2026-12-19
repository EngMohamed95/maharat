# Maharat architecture

Maharat is a modular npm-workspace monorepo. `apps/web` is the public and authenticated UI, `apps/api` owns all authorization and business decisions, and `packages/shared` contains transport-safe contracts. PostgreSQL is the system of record; the browser never persists authoritative marketplace data.

## Runtime boundaries

- **Web:** Next.js App Router, React, TypeScript and Tailwind. Locale-aware pages set `dir=ltr` for English and `dir=rtl` for Arabic.
- **API:** NestJS REST API. A global validation pipe rejects unknown DTO properties, Helmet supplies security headers, CORS is restricted to `WEB_ORIGIN`, and a consistent exception filter shapes errors. Swagger is available only from the API process.
- **Database:** PostgreSQL 17 with Prisma. IDs are UUIDs, event times are `timestamptz`, recurring schedules retain IANA time zones, and money uses integer minor units with three-letter ISO currency codes.
- **Shared package:** framework-neutral types and Zod contracts usable by both applications.

## Booking consistency

Availability shown to a client is advisory. A booking command will run in a database transaction, re-read tutor state and price, calculate the price/fee snapshot on the server, create a short `PENDING_PAYMENT` hold, and return a development mock-payment instruction. The database rejects overlapping active intervals independently for the tutor and student with GiST range exclusion constraints. This closes the race where two requests pass an earlier availability query simultaneously.

`PENDING_PAYMENT` rows participate in overlap checks. A future expiration worker must lock stale rows and transition them to `EXPIRED` in the same transaction used to release their holds. The predicate cannot safely use `now()` because PostgreSQL index predicates must be immutable.

Allowed primary flow is `PENDING_PAYMENT -> CONFIRMED -> COMPLETED`; terminal alternatives are `CANCELLED` and `EXPIRED`. Application services will explicitly authorize each transition and use compare-and-set updates to prevent stale writes.

## Authorization direction

The API defaults to authenticated/denied and explicitly marks only health, CSRF bootstrap, login, and approved tutor discovery as public. Opaque session tokens are hashed before database storage and delivered through HttpOnly SameSite cookies; state-changing requests also require a double-submit CSRF token. Roles are many-to-many, no public registration path can assign Admin, and booking queries apply student/tutor ownership predicates in PostgreSQL rather than filtering returned objects in memory.

Development-only accounts are seeded when `NODE_ENV` is not production. The booking command validates the tutor, time and duration, calculates immutable price/commission snapshots, writes the booking, mock captured payment, payment event and lesson session in one serializable transaction, then returns `CONFIRMED`. The mock provider is not suitable for production.

## Lifecycle transitions

Every transition runs in one transaction and uses a compare-and-set update (`updateMany` filtered on the expected current status), so a stale read cannot overwrite a concurrent change; the loser receives `409 Conflict`.

- **Cancel** (`PATCH /bookings/:id/cancel`): the student, the tutor or an admin may cancel a `PENDING_PAYMENT` or `CONFIRMED` booking. Non-admins can only cancel before the lesson starts. Captured mock payments are refunded in full (refund row, `REFUNDED` payment status and a `REFUND_COMPLETED` event), the lesson session becomes `CANCELLED`, and the action is audit-logged.
- **Complete** (`PATCH /bookings/:id/complete`): only the booking’s tutor or an admin, only after `endsAt`, only from `CONFIRMED`.
- **Tutor application review** (`PATCH /admin/tutor-applications/:id/approve|reject`): admin-only, only from `SUBMITTED`. Approval sets the tutor profile to `APPROVED` and grants the `TUTOR` role; rejection sets it to `REJECTED`. Both are audit-logged.

- **Account suspension** (`PATCH /admin/users/:id/status`): admin-only, never for the caller or another admin, `ACTIVE <-> SUSPENDED` only. Suspension deletes the user's sessions in the same transaction, and login rejects non-active accounts. Successful sign-ins are also written to the audit log.

`GET /dashboard/summary` returns aggregates for the caller’s highest role (admin, then tutor, then student). Ledger entries and payouts are still not written; that is required before any real payment provider is connected.

## Entity relationship diagram

```mermaid
erDiagram
  User ||--o{ UserRole : has
  Role ||--o{ UserRole : grants
  User ||--o| StudentProfile : owns
  User ||--o| TutorProfile : owns
  TutorProfile ||--o{ TutorLanguage : teaches
  Language ||--o{ TutorLanguage : identifies
  User ||--o{ TutorApplication : submits
  TutorApplication ||--o{ TutorDocument : contains
  TutorProfile ||--o{ AvailabilityRule : repeats
  TutorProfile ||--o{ AvailabilityException : overrides
  User ||--o{ Booking : student
  User ||--o{ Booking : tutor
  Booking ||--o| LessonSession : becomes
  Booking ||--o| Review : receives
  Booking ||--o{ Payment : funds
  Payment ||--o{ PaymentEvent : records
  Payment ||--o{ Refund : returns
  Booking ||--o{ LedgerEntry : accounts
  Payment ||--o{ LedgerEntry : accounts
  Refund ||--o{ LedgerEntry : accounts
  User ||--o{ Payout : receives
  Payout ||--o{ PayoutItem : includes
  Booking ||--o{ PayoutItem : earns
  LedgerEntry ||--o| PayoutItem : settles
  User ||--o{ AuditLog : acts
```

## Data invariants

- Booking start is before end; tutor and student differ; active tutor/student intervals cannot overlap.
- Booking price equals platform fee plus tutor earnings, with commission constrained to 0–10,000 basis points.
- Price, currency and commission values are copied onto each booking and never derived from a later profile price.
- Availability weekdays use 0–6 and local wall-clock minutes use 0–1,440 alongside an IANA time zone.
- Payment events accept an external unique ID for later webhook idempotency; payment creation has an application idempotency key.
- Ledger values are positive and direction is explicit, avoiding ambiguous signed amounts.
- Reviews are one per booking and constrained to ratings 1–5.

## Deferred capabilities

Real payment providers, payouts, video, email and deployment are out of scope. Payment and document storage integrations must remain clearly marked development adapters until production providers and signed webhook reconciliation are designed.

