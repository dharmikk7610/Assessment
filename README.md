# Event Ticket Booking System

Full-stack Event Ticket Booking System built for the Incubyte TDD Kata assessment using **Node.js, TypeScript, Express 5, PostgreSQL 16, Prisma 7, React 19, Vite, and Tailwind CSS**.

---

## 1. Problem Statement

Event ticketing platforms must prevent overselling under concurrent requests, preserve historical pricing even if event prices change later, enforce strict role-based access between normal users and administrators, and guarantee atomic seat updates across bookings and cancellations.

---

## 2. Features

### Authentication & Authorization
- User registration (`USER` role enforced server-side; email normalized to lowercase; bcrypt password hashing with 72-byte limit check).
- Login returning HS256-signed JWTs (`1h` default expiration) with uniform `401 INVALID_CREDENTIALS` responses to prevent account enumeration.
- Idempotent admin seeding (`npm run db:seed`) that refuses to promote pre-existing non-admin accounts.
- Frontend JWT persistence in `localStorage` with automatic expiration logout, `401` session clearing, and role-based route guards (`ProtectedRoute`, `AdminRoute`).

### Event Management & Search
- Public paginated listing of upcoming events (`GET /api/events`, with optional `includePast=true`).
- Multi-criteria search (`GET /api/events/search`) supporting case-insensitive partial `name` and `venue` (with PostgreSQL `LIKE` `%`/`_` escaping), exact case-insensitive `category`, inclusive `from`/`to` date ranges, and inclusive `minPrice`/`maxPrice` ranges.
- Admin-only event creation, updates (disallowed after an event starts), deletion (blocked if bookings exist), and atomic seat additions (`POST /api/events/:id/add-seats`, disallowed after an event starts).

### Booking & Cancellation
- Authenticated ticket booking (`POST /api/events/:id/book`) with integer quantity validation, exact integer-cent `BigInt` total price calculation, price snapshot (`unitPrice`, `totalPrice`), and PostgreSQL row-level locking via atomic conditional `UPDATE`.
- Personal booking history (`GET /api/bookings/me`) paginated newest-first with event summaries.
- Owner-only cancellation (`POST /api/bookings/:id/cancel`) before event start time, restoring seats atomically exactly once even under concurrent cancel requests.

### Admin Dashboard & Audit Logging
- **Admin Overview (`/admin`):** Live PostgreSQL KPI cards (`totalUsers`, `totalEvents`, `upcomingEvents`, `pastEvents`, `totalBookings`, `confirmedBookings`, `cancelledBookings`, `totalTicketsSold`, `availableSeats`, snapshot `bookingRevenue`), daily booking chart, status distribution, event popularity ranking, and recent activity feeds (`GET /api/admin/dashboard/stats`).
- **Events Management (`/admin/events`):** Upcoming & past event filtering (`GET /api/admin/events`), creation, editing, deletion with confirmation (`ConfirmDialog`), event detail modal, and atomic seat additions.
- **User Management (`/admin/users`):** Search and role-filterable account table with individual user detail inspection and booking history (`GET /api/admin/users`, `GET /api/admin/users/:id`, `GET /api/admin/users/:id/bookings`), excluding all credential fields.
- **Booking Management (`/admin/bookings`):** Platform-wide reservation ledger with search, status/event/date filters, immutable price snapshot inspection (`GET /api/admin/bookings`, `GET /api/admin/bookings/:id`), and direct navigation to customer profiles and events.
- **Activity & Login Logs (`/admin/activity-logs`):** Append-only security & operational audit trail (`USER_REGISTERED`, `LOGIN_SUCCESS`, `LOGIN_FAILED`, `EVENT_*`, `SEATS_ADDED`, `BOOKING_*`) with sensitive-key redaction and multi-facet filtering (`GET /api/admin/activity-logs`).
- **Platform Settings & User Profile (`/admin/settings`, `/profile`):** Live `/health` connectivity probe, security posture overview, and authenticated user profile summary.

---

## 3. Technology Stack

- **Backend:** Node.js `>=20.19`, TypeScript `5.9`, Express `5.3`, PostgreSQL `16`, Prisma `7.10` (`@prisma/adapter-pg`), Zod `4.6`, `jsonwebtoken` `9.0`, `bcrypt` `6.0`, `helmet` `9.0`, `cors` `2.8`, `express-rate-limit` `8.7`, `pino` `10.4`
- **Backend Testing & Quality:** Jest `30.5`, `ts-jest` `29.4`, Supertest `7.3`, ESLint `10`, Prettier `3.10`
- **Frontend:** React `19.2`, TypeScript `5.9`, Vite `7.3`, Tailwind CSS `4` (`@tailwindcss/vite`), React Router `7.18`, Axios `1.22`
- **Frontend Testing & Quality:** Vitest `5.1`, React Testing Library `16.3`, `@testing-library/jest-dom` `8.0`, `@testing-library/user-event` `14.6`, `jsdom` `29.1`, ESLint `10`, Prettier `3.10`
- **Infrastructure & CI:** Docker, Docker Compose, Nginx `1.27`, GitHub Actions

---

## 4. Architecture

### System Architecture Diagram

```mermaid
flowchart LR
  Browser["React 19 + Tailwind SPA (Vite / Nginx)"] -->|"/api/* + /health"| Express["Express 5 API (Helmet, CORS, Rate Limit)"]
  Express -->|"Zod Validation + JWT Auth"| Controllers["Thin Controllers"]
  Controllers -->|"Dependency-Injected Interfaces"| Services["Domain Services (Auth, Event, Booking, Token)"]
  Services -->|"Transactional Repositories"| Prisma["Prisma 7 (@prisma/adapter-pg)"]
  Prisma -->|"Row Locks + CHECK Constraints"| Postgres[("PostgreSQL 16")]
```

### Layered Backend Design
1. **Routes (`backend/src/routes/`)**: Rate limiting, `authenticate`, `authorize('ADMIN')`, and Zod schema middleware (`validateBody`, `validateQuery`, `validateParams`).
2. **Controllers (`backend/src/controllers/`)**: Thin HTTP adapters extracting validated inputs and returning status codes.
3. **Services (`backend/src/services/`)**: Business rules depending on repository/hasher/token interfaces and injected clocks (`() => Date`) for deterministic unit testing.
4. **Repositories (`backend/src/repositories/`)**: Prisma implementations executing atomic conditional SQL updates inside `$transaction` blocks and mapping Prisma error codes (`P2002`, `P2003`, `P2025`).
5. **Composition Root (`backend/src/app.ts`, `backend/src/server.ts`)**: Builds the Express app via `createApp(deps)` so Supertest drives the real application in-process without binding a network port.

### Database ER Diagram

```mermaid
erDiagram
  users {
    uuid id PK
    varchar name
    varchar email UK
    varchar password
    role role "USER | ADMIN"
    timestamptz created_at
    timestamptz updated_at
  }

  events {
    uuid id PK
    varchar event_code UK
    varchar name
    varchar venue
    varchar category
    text description
    timestamptz event_date_time
    decimal ticket_price "DECIMAL(10,2), >= 0"
    int total_seats "> 0"
    int available_seats "0..total_seats"
    timestamptz created_at
    timestamptz updated_at
  }

  bookings {
    uuid id PK
    uuid user_id FK "ON DELETE RESTRICT"
    uuid event_id FK "ON DELETE RESTRICT"
    int tickets ">= 1"
    decimal unit_price "DECIMAL(10,2), >= 0"
    decimal total_price "DECIMAL(12,2), >= 0"
    timestamptz booking_date_time
    booking_status status "CONFIRMED | CANCELLED"
    timestamptz created_at
    timestamptz updated_at
  }

  audit_logs {
    uuid id PK
    uuid actor_id FK "nullable, ON DELETE SET NULL"
    varchar actor_email
    audit_action action
    audit_entity_type entity_type
    varchar entity_id
    jsonb metadata
    varchar ip_address
    timestamptz created_at
  }

  users ||--o{ bookings : places
  events ||--o{ bookings : reserves
  users ||--o{ audit_logs : performs
```

Database-level `CHECK` constraints in [migration.sql](backend/prisma/migrations/20261210183738_init/migration.sql) enforce `total_seats > 0`, `available_seats >= 0`, `available_seats <= total_seats`, `ticket_price >= 0`, `tickets >= 1`, `unit_price >= 0`, and `total_price >= 0`.

---

## 5. Project Folder Structure

```text
event-ticket-booking/
├── .github/workflows/ci.yml        # GitHub Actions CI (backend + frontend)
├── docker-compose.yml              # PostgreSQL 16 + migrate + backend + frontend
├── docker/postgres/init-test-db.sql
├── prompts/                        # AI conversation exports & index
├── backend/
│   ├── Dockerfile
│   ├── prisma/                     # schema.prisma, migrations/, seed.ts
│   ├── src/
│   │   ├── config/                 # env.ts (Zod), database.ts
│   │   ├── controllers/            # auth, event, booking, admin controllers
│   │   ├── errors/                 # AppError hierarchy
│   │   ├── middleware/             # authenticate, authorize, validate, rate-limit, error-handler
│   │   ├── repositories/           # User, Event, Booking, Admin, AuditLog repositories
│   │   ├── routes/                 # auth, event, booking, admin routers
│   │   ├── seed/                   # idempotent admin seeder
│   │   ├── services/               # AuthService, EventService, BookingService, AdminService, AuditLogService, JwtTokenService
│   │   ├── types/                  # auth, express augmentation, pagination
│   │   ├── utils/                  # logger, money (BigInt), password (bcrypt), sql LIKE escaping
│   │   ├── validators/             # Zod schemas
│   │   ├── app.ts                  # Express composition root
│   │   └── server.ts               # Server entry point + graceful shutdown
│   └── tests/
│       ├── helpers/                # test-app, test-database, fixtures, in-memory fakes
│       ├── unit/                   # 18 unit suites
│       └── integration/            # 15 PostgreSQL + Supertest integration suites
└── frontend/
    ├── Dockerfile
    ├── nginx.conf                  # SPA routing + /api & /health proxy
    ├── public/images/events/       # Category SVG event artwork (music, conference, sports, theater, workshop, default)
    ├── src/
    │   ├── components/             # RouteGuards, ui/ (Alert, Badge, ConfirmDialog, EmptyState, Pagination, Skeleton, Spinner, StatCard)
    │   ├── config/                 # VITE_API_BASE_URL reader
    │   ├── contexts/               # AuthContext (JWT storage, expiry timer, 401 logout)
    │   ├── features/events/        # EventCard
    │   ├── hooks/                  # useEscapeKey modal accessibility hook
    │   ├── layouts/                # AppLayout (responsive navbar), AdminLayout (6-section SaaS sidebar & breadcrumbs)
    │   ├── pages/                  # EventsPage, EventDetailPage, LoginPage, RegisterPage, MyBookingsPage, ProfilePage, admin/*
    │   ├── services/               # apiClient (Axios + interceptors), typed appApi (+ admin & health)
    │   ├── types/                  # API DTO interfaces
    │   └── utils/                  # eventArtwork, format, jwt, validation
    └── tests/                      # 20 Vitest + React Testing Library suites
```

---

## 6. Prerequisites & Local Setup

- **Node.js** `>= 20.19`
- **Docker Desktop** (for PostgreSQL 16)

### 1. Start PostgreSQL
```bash
docker compose up -d postgres
```
This starts PostgreSQL on host port `5434` and creates both `ticketing` (development) and `ticketing_test` (integration tests).

### 2. Backend Setup & Run
```bash
cd backend
cp .env.example .env
# Edit .env with a strong JWT_SECRET (>= 32 chars) and ADMIN_* credentials
npm install
npm run db:deploy
npm run db:seed
npm run dev
```
The API listens on `http://localhost:4000` (health check: `GET http://localhost:4000/health`).

### 3. Frontend Setup & Run
```bash
cd frontend
cp .env.example .env    # Optional; blank uses Vite proxy to http://localhost:4000
npm install
npm run dev
```
The frontend runs on `http://localhost:5173`.

### Environment Variables (Placeholders)

**Backend (`backend/.env.example`):**
```env
NODE_ENV=development
PORT=4000
DATABASE_URL=postgresql://ticketing:ticketing_dev_password@localhost:5434/ticketing?schema=public
TEST_DATABASE_URL=postgresql://ticketing:ticketing_dev_password@localhost:5434/ticketing_test?schema=public
JWT_SECRET=replace-with-a-long-random-secret-of-at-least-32-chars
JWT_EXPIRES_IN=1h
BCRYPT_SALT_ROUNDS=10
CORS_ORIGIN=http://localhost:5173
LOG_LEVEL=info
TRUST_PROXY=false
ADMIN_NAME=System Admin
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=change-me-to-a-Strong-Passw0rd!
```

**Frontend (`frontend/.env.example`):**
```env
VITE_API_BASE_URL=
```

---

## 7. Verification, Test Commands & Results

### Backend Commands (`backend/`)
- `npm run test:unit` — Unit tests only (fast, in-memory)
- `npm run test:integration` — PostgreSQL + Supertest integration & concurrency tests (`--runInBand`)
- `npm test` — Full backend suite (`jest --runInBand`)
- `npm run test:coverage` — Full backend suite with coverage report
- `npm run typecheck` / `npm run lint` / `npm run format:check` / `npm run build`

### Frontend Commands (`frontend/`)
- `npm test` — Vitest + React Testing Library suite (`vitest run`)
- `npm run typecheck` / `npm run lint` / `npm run format:check` / `npm run build`

### Verified Execution Results

| Suite / Check | Command | Result |
|---|---|---|
| Backend Unit + Integration + Coverage | `npm run test:coverage` | **33 suites passed, 305 / 305 tests passed** |
| Backend Coverage (Statements / Branches / Functions / Lines) | `npm run test:coverage` | **97.30% / 84.91% / 98.31% / 97.62%** |
| Backend Format / Lint / Typecheck / Build | `format:check`, `lint`, `typecheck`, `build` | **All PASS (0 errors)** |
| Frontend Tests | `npm test` | **20 test files passed, 79 / 79 tests passed** |
| Frontend Format / Lint / Typecheck / Build | `format:check`, `lint`, `typecheck`, `build` | **All PASS (0 errors)** |

---

## 8. API Endpoint Reference

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Returns `{ status: 'ok', database: 'up' }` (`200`) or `{ status: 'degraded', database: 'down' }` (`503`) |
| `POST` | `/api/auth/register` | Public (rate-limited) | Register a `USER` account (`201`) |
| `POST` | `/api/auth/login` | Public (rate-limited) | Authenticate and receive `{ token, user }` (`200`) |
| `GET` | `/api/events` | Public | Paginated list of upcoming events (`?page&limit&includePast`) |
| `GET` | `/api/events/search` | Public | Filter by `name`, `venue`, `category`, `from`, `to`, `minPrice`, `maxPrice`, `includePast`, `page`, `limit` |
| `GET` | `/api/events/:id` | Public | Retrieve single event details (`200` / `404`) |
| `POST` | `/api/events` | `ADMIN` | Create event (`201`) |
| `PUT` | `/api/events/:id` | `ADMIN` | Update upcoming event fields excluding seats (`200` / `409 EVENT_STARTED`) |
| `DELETE` | `/api/events/:id` | `ADMIN` | Delete event without bookings (`204` / `409 EVENT_HAS_BOOKINGS`) |
| `POST` | `/api/events/:id/add-seats` | `ADMIN` | Atomically add seats to upcoming event (`200` / `409 EVENT_STARTED` / `409 SEAT_LIMIT_EXCEEDED`) |
| `POST` | `/api/events/:id/book` | Authenticated (rate-limited) | Atomically book tickets (`201` / `409 INSUFFICIENT_SEATS` / `409 EVENT_STARTED`) |
| `GET` | `/api/bookings/me` | Authenticated | Paginated bookings for current user (`200`) |
| `POST` | `/api/bookings/:id/cancel` | Booking Owner (rate-limited) | Atomically cancel confirmed booking before event start and restore seats (`200`) |
| `GET` | `/api/admin/dashboard/stats` | `ADMIN` | Platform summary KPIs, 30-day trend, status distribution, popular events, recent activity (`200`) |
| `GET` | `/api/admin/events` | `ADMIN` | List upcoming & past events with search, status/category filters, and booking revenue (`200`) |
| `GET` | `/api/admin/users` | `ADMIN` | Search & role-filter registered users with booking counts, excluding credentials (`200`) |
| `GET` | `/api/admin/users/:id` | `ADMIN` | Inspect account details and confirmed spend (`200` / `404`) |
| `GET` | `/api/admin/users/:id/bookings` | `ADMIN` | Paginated booking history for a specific user (`200` / `404`) |
| `GET` | `/api/admin/bookings` | `ADMIN` | Search & filter all bookings across platform with snapshot pricing (`200`) |
| `GET` | `/api/admin/bookings/:id` | `ADMIN` | Inspect booking details with snapshot vs current event price (`200` / `404`) |
| `GET` | `/api/admin/activity-logs` | `ADMIN` | Paginated, filterable append-only audit & login logs (`200`) |

### Authentication & Authorization Model
- Passwords are hashed with `bcrypt` (`BCRYPT_SALT_ROUNDS` configurable, 72-byte ceiling enforced).
- `JwtTokenService` signs and verifies exclusively with `HS256` and re-validates `sub` and `role` claims via Zod.
- `authenticate` validates `Authorization: Bearer <token>`; `authorize('ADMIN')` restricts admin endpoints (`403 FORBIDDEN` for `USER`).
- Booking cancellation checks `booking.userId === req.user.id`, preventing even admins from cancelling another user's booking (`403 NOT_BOOKING_OWNER`).

---

## 9. Docker & CI/CD

### Full-Stack Docker Compose
```bash
JWT_SECRET="replace-with-your-own-at-least-32-character-secret" docker compose up -d --build
```
- Frontend (Nginx): `http://localhost:8080`
- Backend API: `http://localhost:4000`
- PostgreSQL: `localhost:5434`

### GitHub Actions CI
[.github/workflows/ci.yml](.github/workflows/ci.yml) runs backend formatting, lint, typecheck, build, unit tests, and PostgreSQL-backed integration tests alongside frontend formatting, lint, typecheck, Vitest suite, and Vite build on pushes and PRs to `main`.

---

## 10. Screenshots

> _Pending manual capture: start backend and frontend locally (`npm run dev` in both directories) and add screenshots of the Events Dashboard, Event Booking flow, My Bookings, and Admin Dashboard before final submission._

---

## 11. Known Limitations

- Not yet deployed to a live cloud URL (Dockerfiles and Compose are included for containerized execution).
- Frontend tests mock API responses via `AuthProvider` / `AppApi` injection; end-to-end browser tests (e.g., Playwright) against a live backend are not configured.
- Original AI chat exports must be exported manually into [`prompts/`](prompts/) from the external AI tool sessions.

---

## 12. My AI Usage

- **AI Tools Used:** Claude Code (earlier backend sessions) and Antigravity AI coding assistant (full project audit, React + Tailwind frontend implementation, backend edge-case hardening, Docker/CI setup, and documentation).
- **Tasks AI Assisted With:**
  - Scaffolding TypeScript/Express/Prisma configuration and Zod schemas.
  - Writing unit, integration, concurrency, and React Testing Library test suites following Red-Green-Refactor cycles.
  - Implementing atomic SQL concurrency guards (`updateMany` inside Prisma `$transaction`), PostgreSQL `CHECK` constraints, and React UI components/pages.
  - Setting up multi-stage Dockerfiles, Nginx reverse-proxy configuration, and GitHub Actions CI.
- **How Generated Code Was Reviewed & Verified:**
  - Every generated module was verified against strict TypeScript (`tsc`), ESLint (including React 19 purity/effect rules), Prettier, unit tests, and real PostgreSQL integration/concurrency tests (`289/289` backend tests + `53/53` frontend tests).
- **Decisions & Corrections Made During Review:**
  - Caught and fixed unhandled Prisma `P2003`/`P2025` exceptions (deleted-user booking and concurrent event delete races) that previously returned HTTP `500` instead of `401`/`404`/`409`.
  - Wrapped `addSeats` in `$transaction`, rejected `addSeats` and `PUT /api/events/:id` on already-started events (`409 EVENT_STARTED`), and added `--runInBand` to `test`/`test:coverage` scripts so integration suites never collide on shared DB truncation.
  - Fixed React 19 `react-hooks/purity`, `react-hooks/refs`, and `react-hooks/set-state-in-effect` issues flagged by ESLint.
- **Complete Session Logs:** Stored/indexed in [`prompts/`](prompts/). _(Review and personalize this section with any specific observations from your own prompting workflow before submission.)_
