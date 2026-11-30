# Schedula Testing & Workshop Demonstration Guide

## Automated Checks (No External Credentials Required)

Run these commands inside `schedula/`:

```bash
npm run typecheck   # Verifies strict TypeScript compilation across app + workers
npm run lint        # Verifies Next.js ESLint + React hooks rules
npm run test        # Runs slot calculator, Kafka contract, and Valkey/validation tests
npm run build       # Verifies Next.js production bundle
```

---

## End-to-End Verification Checklist (With Live Aiven Credentials)

Ensure `.env` is configured with Aiven PostgreSQL, Aiven Valkey, and Aiven Kafka, and run:
1. `npm run prisma:migrate`
2. `npm run prisma:seed`
3. Start Next.js (`npm run dev`), Outbox Publisher (`npm run worker:outbox`), and Notification Worker (`npm run worker:notifications`).

### Test 1 — Authentication
1. Open `/register`, create a host account (or sign in at `/login` as `rakshitha@schedula.edu` / `SchedulaDemo123!`).
2. Confirm redirect to `/dashboard` and verify `/dashboard` redirects unauthenticated requests to `/login`.
3. Click the logout icon in the sidebar and confirm session cookie is cleared.

### Test 2 — Appointment Management
1. Visit `/dashboard/appointments`.
2. Create an appointment type (e.g., `Architecture Office Hours`, `30` minutes, `Zoom`).
3. Visit `/book/<your-username>` and verify the new appointment type appears immediately.
4. Deactivate it in `/dashboard/appointments` and confirm it disappears from `/book/<your-username>`.

### Test 3 — Availability Calculation
1. Visit `/dashboard/availability`.
2. Configure working hours (e.g., `09:00`–`17:00`), add a break (`13:00`–`14:00`), set `10` min buffer, and block a specific date.
3. Query `GET /api/availability/slots?username=rakshitha&appointmentTypeId=<id>&date=<blocked-date>` and verify empty slots with your custom reason.
4. Query an open weekday and verify no slots fall inside the break period.

### Test 4 & 5 — Public Booking, Valkey Caching, Locking & Idempotency
1. Open `/book/rakshitha`, select `Student Mentoring`, pick an open date and time slot, fill guest details, and submit.
2. Verify redirect to `/book/rakshitha/confirmed/<bookingId>`.
3. Verify in Valkey / API:
   - First `GET /api/availability/slots` returns `"cacheHit": false`; second returns `"cacheHit": true`.
   - After booking, the booked slot (plus buffer) is invalidated in Valkey and no longer returned as available.
   - Re-sending the exact same `POST /api/bookings` with the same `Idempotency-Key` header returns the existing booking without creating a duplicate row.
   - Sending two concurrent `POST /api/bookings` requests for the same slot results in one `201 Created` and one `409 Conflict`.

### Test 6 & 7 — Transactional Outbox, Aiven Kafka & Notification Worker
1. Confirm `outbox_events` receives a `PENDING` row in the same PostgreSQL transaction as `bookings`.
2. Observe `workers/outbox-publisher.ts` publish the `appointment.created` event to topic `appointment-created` and mark `outbox_events.status = 'PUBLISHED'`.
3. Observe `workers/notification-worker.ts` (group `notification-service`) consume the event, send SMTP email or log via the development mailer, and write `notification_logs` (`SENT` or `LOGGED_DEV`).
4. Cancel the booking from `/dashboard/bookings` and observe the `appointment-cancelled` event flow end-to-end, plus the freed slot reappearing on `/book/rakshitha`.
5. Replay the same `eventId` and verify `notificationsService.processDomainEvent` skips duplicate delivery cleanly.
