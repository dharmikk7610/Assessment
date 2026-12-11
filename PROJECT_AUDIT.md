# Project Audit Report — Event Ticket Booking System

**Audit Date:** 2026-12-11  
**Baseline Status:** Backend ~85% complete (276/276 tests passing); Frontend unimplemented placeholder (1/1 smoke test); Documentation & `prompts/` incomplete.

---

## 1. Existing Architecture

### Backend (`backend/`)
- **Stack:** Node.js (`>=20.19`), TypeScript (`strict: true`, `noUncheckedIndexedAccess: true`), Express 5, PostgreSQL 16, Prisma 7 (`@prisma/adapter-pg`), Zod 4, JWT (`jsonwebtoken`, HS256), `bcrypt`, Jest 30, Supertest, Pino.
- **Layering:**
  - `src/routes/` — Route definitions, rate limiting (`express-rate-limit`), authentication (`authenticate`), role authorization (`authorize`), and Zod request validation (`validateBody`, `validateQuery`, `validateParams`).
  - `src/controllers/` — Thin HTTP adapters (`AuthController`, `EventController`, `BookingController`).
  - `src/services/` — Business rules (`AuthService`, `EventService`, `BookingService`, `JwtTokenService`) depending on repository/hasher interfaces and injected clocks (`() => Date`).
  - `src/repositories/` — Prisma persistence (`PrismaUserRepository`, `PrismaEventRepository`, `PrismaBookingRepository`) with atomic conditional SQL updates inside transactions and exact 2-decimal string conversions.
  - `src/app.ts` & `src/server.ts` — Explicit composition root (`createApp(deps)`) separated from HTTP server startup and graceful shutdown.
- **Database (`backend/prisma/`):**
  - Tables: `users`, `events`, `bookings` with UUID primary keys, `DECIMAL(10,2)` / `DECIMAL(12,2)` money columns, `onDelete: Restrict` foreign keys, query indexes, and 7 hand-written `CHECK` constraints in `migrations/20261210183738_init/migration.sql`.

### Frontend (`frontend/`)
- **Stack:** React 19, TypeScript, Vite 7, Vitest 5, React Testing Library.
- **Current State:** Vite starter stub (`src/App.tsx` renders only `<h1>Event Ticket Booking</h1>`). Tailwind CSS, React Router, and HTTP client libraries mentioned in `README.md` are not yet installed.

---

## 2. Working Features (Verified)

- **Authentication:** `POST /api/auth/register` (USER-only, email normalization, bcrypt hashing, 72-byte password cap) and `POST /api/auth/login` (uniform `401 INVALID_CREDENTIALS`, HS256 JWT, auth rate limiting).
- **Admin Seeding:** Idempotent `seedAdmin` using `ADMIN_*` env vars, refusing to promote existing non-admin accounts.
- **Event Management & Search:** `POST /api/events` (ADMIN), `GET /api/events` (paginated, excludes past events by default), `GET /api/events/search` (partial case-insensitive `name`/`venue` with `%`/`_` LIKE escaping, exact case-insensitive `category`, inclusive `from`/`to` & `minPrice`/`maxPrice`), `GET /api/events/:id`, `PUT /api/events/:id` (ADMIN), `DELETE /api/events/:id` (ADMIN, blocks if bookings exist), `POST /api/events/:id/add-seats` (ADMIN, **uncommitted** in working tree).
- **Ticket Booking & Cancellation:** `POST /api/events/:id/book` (atomic conditional seat claim + booking insert in `$transaction`, `BigInt` cent math, price snapshot, concurrency-tested), `GET /api/bookings/me` (paginated, owner-scoped), `POST /api/bookings/:id/cancel` (owner-only, rejects past/already-cancelled, atomic single-restore in `$transaction`).

---

## 3. Missing Features

1. **Complete React + Tailwind CSS Frontend:**
   - Styling setup (Tailwind CSS), navigation (`react-router-dom`), centralized API client, auth context & JWT persistence/expiry handling.
   - Protected routes and Admin-only routes.
   - Screens: Register, Login, Event Dashboard (cards, search, filters, pagination), Event Details & Booking form, My Bookings & Cancellation flow, Admin Dashboard (create/edit/delete events, add seats).
   - Loading, empty, error states, client validation, accessible & responsive UI.
2. **Backend Operational Endpoints & Config:**
   - `GET /health` endpoint (app + DB availability).
   - Startup validation of `JWT_EXPIRES_IN`.
   - Configurable `trust proxy` for reverse-proxy deployments.
3. **Submission Artifacts:**
   - Completed root `README.md` (architecture/ER diagrams, API reference, verified test & coverage report, screenshots, `My AI Usage`).
   - Original AI conversation exports in `prompts/`.
4. **Bonus CI/CD & Containerization:**
   - `.github/workflows/` CI pipeline, `backend/Dockerfile`, `frontend/Dockerfile`, full `docker-compose.yml`.

---

## 4. Bugs and Edge Cases

1. **Deleted user with a valid JWT (`P2003` -> HTTP 500):** `PrismaBookingRepository.bookTickets` fails FK constraint on `userId` if a user is deleted while holding a valid JWT, returning `500 INTERNAL_ERROR` (masked in `book-tickets.test.ts` by `>= 400`).
2. **Event deletion concurrency race (`P2003` / `P2025` -> HTTP 500):** `EventService.delete` runs `countBookings` then `delete` non-atomically; concurrent booking or concurrent delete triggers unhandled `P2003` / `P2025`.
3. **`add-seats` uncommitted & non-transactional read:** `PrismaEventRepository.addSeats` runs `updateMany` + `findUnique` outside `$transaction`, lacks past-event rejection (`EVENT_STARTED`), and `event-add-seats.service.test.ts` fails `prettier --check`.
4. **Updating started events:** `PUT /api/events/:id` only checks `eventDateTime > now` when `eventDateTime` is supplied, allowing edits to already-started events.
5. **Minor code quality:** `as NonNullable<typeof booking>` casts in `BookingRepository.cancelBooking`, duplicated pagination envelope construction in `EventService` and `BookingService`, raw `res.locals['query']` casts in controllers.

---

## 5. Security Issues

- **Medium:**
  - `trust proxy` is not configured, which can break `express-rate-limit` client IP isolation behind reverse proxies.
  - Unhandled Prisma `P2003`/`P2025` errors fall through to `500` instead of deterministic `401`/`404`/`409` responses.
  - Booking/cancellation endpoints have no rate limiting.
- **Low:**
  - `JWT_EXPIRES_IN` format is not validated at startup.
  - Frontend token handling and XSS/401 auto-logout behavior are not yet implemented.

---

## 6. Testing Gaps

- **Frontend:** Only 1 placeholder smoke test (`App.test.tsx`); zero tests for auth, route guards, event search/filters, booking, cancellation, admin CRUD, add-seats, or loading/error/empty states.
- **Backend:** Missing tests for deleted-user booking (exact `401` response), concurrent event delete vs booking, concurrent update/delete (`P2025`), `add-seats` & `PUT` on started events, invalid `JWT_EXPIRES_IN`, health endpoint, and centralized Prisma error mapping.
- **Coverage & Formatting:** `backend/coverage/` on disk is stale (`05:55:05`), and `npm run format:check` currently fails on `event-add-seats.service.test.ts`.

---

## 7. Documentation & Git Gaps

- `README.md` is a WIP stub mentioning uninstalled frontend libraries (`Tailwind CSS`, `React Router`, `Axios`, `React Hook Form`) and incomplete `My AI Usage`.
- `prompts/` contains only `prompts/README.md` with no exported AI transcripts.
- Git working tree has uncommitted `add-seats` changes; earlier commits show 1–4s batch timestamps (with `9f8395e` noting history reconstruction), so real-time TDD must be practiced and preserved cleanly for all new work.

---

## 8. Prioritized Implementation Plan

1. **Phase 1 (P0): Complete React + Tailwind Frontend (strict TDD)**
   - Install/configure Tailwind CSS, `react-router-dom`, `axios`.
   - Build centralized typed API client, auth context, JWT persistence & expiration/401 handling, protected & admin route guards, layout.
   - Implement & test Auth pages, Event Dashboard + Search/Filters/Pagination, Event Details & Booking flow, My Bookings & Cancellation, and Admin Dashboard (CRUD + Add Seats).
2. **Phase 2 & 3 (P0/P1): Backend Business Logic, Edge Cases & Security (strict TDD)**
   - Commit clean `add-seats` fixes (`$transaction`, `EVENT_STARTED` on past events, Prettier fix).
   - Disallow updates on started events (`409 EVENT_STARTED`).
   - Handle deleted-user booking (`401 USER_NOT_FOUND`), atomic/race-safe event deletion, and centralized `P2002`/`P2003`/`P2025` mapping.
   - Add `/health` (app + DB check), validate `JWT_EXPIRES_IN`, configure `TRUST_PROXY`, add booking/cancel rate limiter, clean up pagination helper & casts.
3. **Phase 4 & 5 (P0/P1): Full Verification & Clean Git Commits**
   - Verify backend & frontend tests, fresh coverage, typecheck, lint, format, and production builds.
4. **Phase 6 (P0): Complete `README.md` & `prompts/`**
   - Document verified implementation, diagrams, API reference, screenshots, fresh coverage/test report, `My AI Usage`, and exported AI transcripts.
5. **Phase 7 & 8 (P3): CI/CD, Dockerfiles & Final Readiness Audit**
   - Add GitHub Actions CI, backend/frontend Dockerfiles, Compose wiring, and final submission audit.
