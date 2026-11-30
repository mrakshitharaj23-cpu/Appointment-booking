# Schedula — Production-Style Appointment Booking SaaS

Schedula is a modern, Calendly-inspired appointment scheduling SaaS built as a **service-driven modular monolith** with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Prisma ORM**, **Aiven PostgreSQL**, **Aiven Valkey**, and **Aiven Kafka**.

---

## Architecture Overview

Schedula runs as a **single Next.js application** with independently organized business services and two independently executable Node.js worker scripts in the same repository (`workers/outbox-publisher.ts` and `workers/notification-worker.ts`).

```
                       ┌──────────────────────────────────────┐
                       │        Next.js App Router UI         │
                       │  Landing • Auth • Dashboard • /book  │
                       └──────────────────┬───────────────────┘
                                          │
                       ┌──────────────────▼───────────────────┐
                       │     Thin Route Handlers (/api/*)     │
                       └──────────────────┬───────────────────┘
                                          │
   ┌──────────────────────────────────────┼──────────────────────────────────────┐
   │                                      │                                      │
┌──▼─────────────┐              ┌─────────▼────────┐                  ┌──────────▼─────────┐
│  Auth & Users  │              │  Appointments &  │                  │      Bookings        │
│    Service     │              │   Availability   │                  │      Service         │
└──┬──────────┬──┘              └──┬────────────┬──┘                  └──┬───────────┬───────┘
   │          │                    │            │                        │           │
   │     ┌────▼────────────────────▼────┐       │                        │           │
   │     │         Aiven Valkey         │◄──────┼────────────────────────┘           │
   │     │ • Profile & Slot Caching     │       │                                    │
   │     │ • Atomic NX Slot Locks       │       │                                    │
   │     │ • Rate Limiting & Idempotency│       │                                    │
   │     └──────────────────────────────┘       │                                    │
   │                                            │                                    │
┌──▼────────────────────────────────────────────▼────────────────────────────────────▼───┐
│                                   Aiven PostgreSQL                                     │
│  users • user_profiles • appointment_types • availability_rules • availability_breaks  │
│  unavailable_dates • bookings (exclusion constraint) • booking_history                 │
│  notification_logs • outbox_events                                                     │
└──────────────────────────────────────────────────┬─────────────────────────────────────┘
                                                   │  FOR UPDATE SKIP LOCKED
                                        ┌──────────▼──────────┐
                                        │  Outbox Publisher   │
                                        │ (workers/outbox-    │
                                        │  publisher.ts)      │
                                        └──────────┬──────────┘
                                                   │
                                        ┌──────────▼──────────┐
                                        │     Aiven Kafka     │
                                        │ • appointment-created
                                        │ • appointment-cancelled
                                        └──────────┬──────────┘
                                                   │  group: notification-service
                                        ┌──────────▼──────────┐
                                        │ Notification Worker │
                                        │ (workers/           │
                                        │ notification-worker)│
                                        └──────────┬──────────┘
                                                   │
                                        ┌──────────▼──────────┐
                                        │ SMTP / Dev Logger + │
                                        │  notification_logs  │
                                        └─────────────────────┘
```

### Core Architectural Guarantees

1. **PostgreSQL as Source of Truth**: All bookings, availability rules, history records, and outbox events live in PostgreSQL. Concurrent bookings for the same host are serialized via `SELECT ... FOR UPDATE` on `user_profiles` plus a PostgreSQL `btree_gist` exclusion constraint (`bookings_no_overlap`).
2. **Valkey Coordination & Speed**: Availability responses (`availability:host:<hostId>:<date>`), public profiles (`profile:username:<username>`), short-lived slot locks (`lock:host<hostId>:<date>:<HH:mm>` via `SET NX PX`), rate limits, and idempotency keys are handled by Aiven Valkey with safe degradation.
3. **Transactional Outbox + Kafka**: Booking creation and cancellation write both the `bookings` row and the `outbox_events` row in the **same PostgreSQL transaction**. `workers/outbox-publisher.ts` publishes safely to Aiven Kafka, and `workers/notification-worker.ts` (consumer group `notification-service`) processes events idempotently using `notification_logs.event_id`.

---

## Project Structure

```
schedula/
├── src/
│   ├── app/                      # Next.js App Router pages & thin /api/* Route Handlers
│   ├── components/               # Reusable SaaS UI components
│   ├── config/env.ts             # Zod-validated environment configuration
│   ├── events/contracts/         # Framework-independent versioned Kafka event contracts
│   ├── infrastructure/           # Shared Aiven PostgreSQL, Valkey, and Kafka adapters
│   ├── modules/                  # Independently organized business services & repositories
│   │   ├── auth/
│   │   ├── users/
│   │   ├── appointments/
│   │   ├── availability/
│   │   ├── bookings/
│   │   └── notifications/
│   └── shared/                   # Errors, structured logger, API helpers, sanitization
├── workers/
│   ├── outbox-publisher.ts       # Independently executable transactional outbox publisher
│   └── notification-worker.ts    # Independently executable Kafka notification consumer
├── prisma/
│   ├── schema.prisma             # 10 normalized PostgreSQL tables
│   ├── migrations/0001_init/     # SQL migration + btree_gist overlap constraint
│   └── seed.ts                   # Realistic demo dataset (Rakshitha Rajpurohit)
├── tests/                        # Unit & contract test suite
├── docs/                         # Detailed API reference & workshop demonstration guide
└── .env.example
```

---

## Setup Instructions

### 1. Prerequisites

- Node.js 20+ and npm
- An **Aiven PostgreSQL** service
- An **Aiven Valkey** service
- An **Aiven Kafka** service (with topics `appointment-created` and `appointment-cancelled`, or auto-topic creation enabled)

### 2. Install Dependencies

```bash
cd schedula
npm install
```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` and populate your Aiven service connection details:

```bash
cp .env.example .env
```

Required variables:

| Variable | Description |
| --- | --- |
| `DATABASE_URL` | Aiven PostgreSQL URI with `?sslmode=require` |
| `VALKEY_URL` | Aiven Valkey URI (`rediss://default:<password>@<host>:<port>`) |
| `KAFKA_BROKERS` | Comma-separated Aiven Kafka host:port |
| `KAFKA_USERNAME` | Kafka SASL username (e.g., `avnadmin`) |
| `KAFKA_PASSWORD` | Kafka SASL password |
| `KAFKA_CLIENT_ID` | Defaults to `schedula` |
| `KAFKA_SSL` | Set `true` for Aiven Kafka TLS |
| `SESSION_SECRET` | Random secret string (minimum 32 characters) |
| `SMTP_HOST` / `PORT` / `USER` / `PASSWORD` / `FROM` | Optional SMTP credentials (falls back to dev logger if omitted) |

### 4. Initialize Database & Seed Demo Data

```bash
npm run prisma:generate
npm run prisma:migrate
npm run prisma:seed
```

Seeded demo host credentials:
- **Email**: `rakshitha@schedula.edu`
- **Password**: `SchedulaDemo123!`
- **Public Booking URL**: `/book/rakshitha`

### 5. Run the Application & Workers

Open three terminals inside `schedula/`:

```bash
# Terminal 1: Next.js application
npm run dev

# Terminal 2: Outbox publisher (PostgreSQL outbox_events -> Aiven Kafka)
npm run worker:outbox

# Terminal 3: Notification worker (Aiven Kafka consumer group: notification-service)
npm run worker:notifications
```

Visit `http://localhost:3000` (and `/api/health` to inspect live connectivity to PostgreSQL, Valkey, Kafka, and SMTP).

---

## Verification & Testing

Run static checks and unit/contract tests:

```bash
npm run typecheck
npm run lint
npm run test
npm run build
```

For full end-to-end verification instructions (Authentication, Appointments, Availability, Valkey caching/locks/idempotency, and Kafka outbox/worker delivery), see:
- [docs/API.md](./docs/API.md) — Complete REST API documentation
- [docs/WORKSHOP_GUIDE.md](./docs/WORKSHOP_GUIDE.md) — Step-by-step testing & workshop demonstration guide
