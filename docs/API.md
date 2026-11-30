# Schedula REST API Reference

All responses follow a consistent JSON envelope:

Success:
```json
{ "ok": true, "data": { ... } }
```

Error:
```json
{ "ok": false, "error": { "code": "CONFLICT", "message": "...", "details": ... } }
```

---

## Health & Diagnostics

- `GET /api/health` — Checks configuration and live connectivity for Aiven PostgreSQL, Aiven Valkey, Aiven Kafka, and SMTP.

## Authentication (`/api/auth/*`)

- `POST /api/auth/register` — Register a new host account (`fullName`, `email`, `username`, `password`, `timeZone`). Sets HTTP-only `schedula_session` cookie.
- `POST /api/auth/login` — Authenticate host (`email`, `password`). Sets `schedula_session` cookie.
- `POST /api/auth/logout` — Clears session cookie.
- `GET /api/auth/me` — Returns authenticated host user details.

## Profile & Dashboard

- `GET /api/profile` — Fetch authenticated host's private profile.
- `PATCH /api/profile` — Update `fullName`, `email`, `username`, `profileImage`, `bio`, `timeZone`. Invalidates Valkey profile and availability caches.
- `GET /api/dashboard` — Returns live aggregate counts (`totalAppointments`, `upcomingAppointments`, `completedAppointments`, `cancelledAppointments`, `pendingAppointments`, `activeAppointmentTypes`), `recentActivity`, and recent `notifications`.

## Appointment Types (`/api/appointments/*`)

- `GET /api/appointments` — List all appointment types owned by the authenticated host.
- `POST /api/appointments` — Create appointment type (`title`, `description`, `durationMinutes`, `location`, `color`, `isActive`).
- `GET /api/appointments/:id` — Get appointment type details.
- `PATCH /api/appointments/:id` — Edit fields or toggle `isActive`.
- `DELETE /api/appointments/:id` — Delete appointment type (blocked with `409 Conflict` if bookings already reference it).

## Availability (`/api/availability/*`)

- `GET /api/availability` — Get host time zone, booking limits (`bufferMinutes`, `minAdvanceMinutes`, `maxAdvanceDays`), 7 weekday rules, breaks, and unavailable dates.
- `PUT /api/availability` — Atomically update settings, weekday rules, and break periods. Invalidates all host availability caches in Valkey.
- `POST /api/availability/unavailable-dates` — Block a specific `YYYY-MM-DD` date (`date`, `reason`).
- `DELETE /api/availability/unavailable-dates/:id` — Remove an unavailable date override.
- `GET /api/availability/slots?username=<username>&appointmentTypeId=<id>&date=<YYYY-MM-DD>` — Public rate-limited endpoint returning calculated open time slots in UTC + host local labels. Cached in Valkey under `availability:host:<hostId>:<date>`.

## Public Host & Bookings (`/api/public/*`, `/api/bookings/*`)

- `GET /api/public/hosts/:username` — Public host profile and active appointment types.
- `GET /api/bookings?status=CONFIRMED` — List host bookings with optional `status` filter (`PENDING`, `CONFIRMED`, `CANCELLED`, `COMPLETED`).
- `POST /api/bookings` — Public rate-limited booking creation (`username`, `appointmentTypeId`, `startTime`, `guestName`, `guestEmail`, `guestNotes`, `guestTimeZone`, optional `idempotencyKey` or `Idempotency-Key` header). Uses Valkey slot lock + idempotency + PostgreSQL transaction + `outbox_events`.
- `GET /api/bookings/:id` — Booking details including `history`.
- `POST /api/bookings/:id/confirm` — Transition `PENDING` → `CONFIRMED`.
- `POST /api/bookings/:id/complete` — Transition `CONFIRMED` / `PENDING` → `COMPLETED`.
- `POST /api/bookings/:id/cancel` — Cancel booking with optional `{ "reason": "..." }`, insert `appointment-cancelled` into `outbox_events`, and invalidate Valkey availability cache.
- `POST /api/bookings/:id/reschedule` — Move booking to a new available `startTime` using Valkey lock + PostgreSQL overlap validation.
