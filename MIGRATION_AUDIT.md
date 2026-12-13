# Phase 0 — Repository & Migration Audit (`event-ticket-booking`)

> **Generated during Phase 0 only.** Zero source code files were modified or deleted.

---

## 1. Critical Pre-Migration Findings (Read Before Approving Phase 1)

### A. Existing Stack Is Express + TypeScript + PostgreSQL (Not MERN / MongoDB)
- Inspecting `c:\coding\Freelancing\assisments` confirms there is **no MongoDB / MERN** codebase here.
- `event-ticket-booking/` already runs **Node.js >= 20.19, TypeScript 5.9, Express 5.3, PostgreSQL 16 (and Neon in prod), Prisma 7.10, Zod 4.6, React 19.2, Tailwind CSS v4**.
- Migrating to **Spring Boot 3.x + Java 17** therefore means replacing the **Node/Express/Prisma** layer while **reusing the exact PostgreSQL relational model and React 19 SPA**.

### B. Incubyte Technology Compliance Risk
- The written assessment requirements restrict the backend to **Node.js / TypeScript (Express or NestJS), Python (Django or FastAPI), or Ruby on Rails** and explicitly warn: *"If the existing project uses Spring Boot, Java, or another backend technology outside the explicitly listed options, identify this as a compliance risk. Do not assume an exception has been granted."*
- **Do not proceed to Phase 1 unless Incubyte explicitly approved Java / Spring Boot** for this submission (or this migration is for a separate Spring Boot portfolio/interview track).

### C. Local Environment Readiness
- **Java 17:** Installed (`java version "17.0.10" 2024-01-16 LTS`).
- **Maven (`mvn`):** **Not installed** globally (`CommandNotFoundException`). Phase 1 would need Maven Wrapper (`mvnw` / `mvnw.cmd`) or global Maven installation.
- **Docker + PostgreSQL 16:** Installed (`ticketing-postgres` runs locally on `localhost:5434` with `ticketing` + `ticketing_test`).

---

## 2. Existing Project Architecture

### Backend (`event-ticket-booking/backend/`)
Strict layered architecture wired by manual constructor injection at `src/app.ts` / `src/server.ts`:
1. **Routes (`src/routes/`):** Express routers (`auth`, `events`, `bookings`, `admin`) composing `rate-limit`, `authenticate`, `authorize('ADMIN')`, and Zod schema middleware (`validateBody`, `validateQuery`, `validateParams`).
2. **Controllers (`src/controllers/`):** Thin HTTP adapters (`AuthController`, `EventController`, `BookingController`, `AdminController`).
3. **Services (`src/services/`):** Domain business logic (`AuthService`, `EventService`, `BookingService`, `AdminService`, `AuditLogService`, `JwtTokenService`) using injected `() => Date` clocks for deterministic testing.
4. **Repositories (`src/repositories/`):** Prisma 7 + `@prisma/adapter-pg` repositories (`User`, `Event`, `Booking`, `Admin`, `AuditLog`) executing conditional atomic SQL updates inside `$transaction`.
5. **Cross-cutting:** Centralized `errorHandler` mapping `AppError`, malformed JSON, and Prisma `P2002`/`P2003`/`P2025` codes; `helmet`; normalized `CORS_ORIGIN` allowlist; structured `pino` HTTP logs.

### Frontend (`event-ticket-booking/frontend/`)
- Modular React 19 + Vite + Tailwind v4 SPA (`src/layouts/`, `src/contexts/AuthContext.tsx`, `src/components/RouteGuards.tsx`, `src/services/api.ts` + `apiClient.ts`, `src/pages/`, `src/pages/admin/`, `src/features/events/`, `src/hooks/useEscapeKey.ts`).
- Typed `appApi` reads `VITE_API_BASE_URL || VITE_API_URL` and routes all calls (`/api/*` + `/health`) cleanly with Axios interceptors attaching `Bearer` tokens and handling `401` auto-logout.

---

## 3. Existing Database Models (`backend/prisma/schema.prisma` + SQL Migrations)

PostgreSQL schema consists of 4 tables, 4 enums, and 7 hand-written SQL `CHECK` constraints:

1. **`users`** (`id` UUID PK, `name` VARCHAR(100), `email` VARCHAR(255) UNIQUE, `password` VARCHAR(255), `role` ENUM `USER|ADMIN`, `created_at`, `updated_at`)
2. **`events`** (`id` UUID PK, `event_code` VARCHAR(30) UNIQUE, `name` VARCHAR(150), `venue` VARCHAR(150), `category` VARCHAR(50), `description` TEXT, `event_date_time` TIMESTAMPTZ(3), `ticket_price` DECIMAL(10,2), `total_seats` INT, `available_seats` INT, `created_at`, `updated_at`)
   - Indexes: `event_date_time`, `category`, `venue`
   - `CHECK` constraints: `total_seats > 0`, `available_seats >= 0`, `available_seats <= total_seats`, `ticket_price >= 0`
3. **`bookings`** (`id` UUID PK, `user_id` FK `ON DELETE RESTRICT`, `event_id` FK `ON DELETE RESTRICT`, `tickets` INT, `unit_price` DECIMAL(10,2), `total_price` DECIMAL(12,2), `booking_date_time` TIMESTAMPTZ(3), `status` ENUM `CONFIRMED|CANCELLED`, `created_at`, `updated_at`)
   - Indexes: `(user_id, created_at)`, `event_id`
   - `CHECK` constraints: `tickets >= 1`, `unit_price >= 0`, `total_price >= 0`
4. **`audit_logs`** (`id` UUID PK, `actor_id` FK nullable `ON DELETE SET NULL`, `actor_email` VARCHAR(255), `action` `AuditAction` enum, `entity_type` `AuditEntityType` enum, `entity_id` VARCHAR(64), `metadata` JSONB, `ip_address` VARCHAR(45), `created_at`)

---

## 4. Existing Feature Inventory

### Backend Features
- Public `/health` endpoint verifying DB connectivity (`200 ok/up` vs `503 degraded/down`).
- `USER`-only registration, BCrypt login, `HS256` JWT signing/validation, idempotent admin seeding (`seed-admin.ts` + `run-seed.ts`).
- Admin event CRUD (`POST`/`PUT`/`DELETE`), atomic `add-seats` (blocked once event starts; max `1,000,000` total seats), delete protection when bookings exist (`409 EVENT_HAS_BOOKINGS` / `P2003`).
- Multi-criteria event search (`name`, `venue` case-insensitive escaped `LIKE`, `category` case-insensitive exact, `from`/`to`, `minPrice`/`maxPrice`, `includePast`).
- Atomic concurrency-safe booking (`updateMany` `availableSeats >= tickets AND eventDateTime > now` inside `$transaction`), `BigInt` exact cent multiplication, `unitPrice`/`totalPrice` snapshots, deleted-user `P2003` rollback (`401 USER_NOT_FOUND`).
- Owner-only pre-start booking cancellation restoring seats once even under parallel requests (`403 NOT_BOOKING_OWNER`, `409 ALREADY_CANCELLED`, `409 EVENT_STARTED`).
- 8 Admin console APIs (`dashboard/stats`, `events`, `users`, `users/:id`, `users/:id/bookings`, `bookings`, `bookings/:id`, `activity-logs`) with zero password leakage and sensitive-key redaction in audit metadata.

### Frontend Features
- Storefront (`/`), Event Detail + Checkout (`/events/:id`), Login (`/login`), Register (`/register`), My Bookings (`/bookings`), Account Profile (`/profile`), Protected & Admin route guards.
- 6-section Admin Dashboard (`/admin` Overview KPIs/charts/feeds, `/admin/events` CRUD/search/filters/add-seats, `/admin/users` + booking history drawer, `/admin/bookings` + snapshot breakdown, `/admin/activity-logs`, `/admin/settings` `/health` monitor).

---

## 5. Existing Verified Test Results

Executed fresh against current `HEAD b8f53b7`:
- **Backend (`npm run test:coverage`):** **33 / 33 suites passed, 305 / 305 tests passed** (`95.00%` Statements, `83.06%` Branches, `97.22%` Functions, `95.23%` Lines), including PostgreSQL concurrency (`booking-concurrency.test.ts`), schema `CHECK` constraints, and admin/audit integration tests.
- **Backend Static Checks (`format:check`, `lint`, `typecheck`, `build`):** All **PASS (0 errors)**.
- **Frontend (`npm test`):** **20 / 20 test files passed, 79 / 79 tests passed** (Vitest + React Testing Library with mocked `AppApi`).
- **Frontend Static Checks (`format:check`, `lint`, `typecheck`, `build`):** All **PASS (0 errors)**.

---

## 6. Known Gaps & Bugs Found in Existing Repository

1. **Uncommitted local diff:** `.github/workflows/ci.yml` has uncommitted changes (`deploy-frontend` job added inline even though `deploy-frontend-vercel.yml` already exists separately).
2. **Dead legacy component:** `frontend/src/pages/AdminDashboardPage.tsx` (and its test file) is unrouted in `App.tsx`, duplicated by `pages/admin/AdminEventsPage.tsx`.
3. **Inconsistent error constructor order:** `ConflictError(code, message)` swaps parameter order relative to `NotFoundError(message, code)`, `UnauthorizedError(message, code)`, `ForbiddenError(message, code)`.
4. **Submission documentation/AI gaps:** `prompts/` has no exported AI transcripts (`prompts/README.md` only), Git history has zero `Co-Authored-By:` trailers, and `README.md` still has pending screenshot placeholders + pre-`run-seed.ts` coverage numbers.
5. **No true E2E browser suite:** Frontend tests mock `AppApi` completely; live browser QA could not connect (`DevToolsActivePort` missing).
6. **Spring Boot contract mismatch risk:** Current backend API uses field names `tickets`, `unitPrice`, `totalPrice` (and no `bookingReference` column). Prompt section 4D mentions `ticketQuantity`, `unitPriceSnapshot`, `bookingReference` — changing these in Spring Boot without updating the React frontend would break `MyBookingsPage`, `EventDetailPage`, and `AdminBookingsPage`.

---

## 7. MERN-to-Spring Boot Mapping & Migration Risks

| Concern | Current Implementation | Target Spring Boot 3.x Implementation |
|---|---|---|
| HTTP Runtime | Node 22 + Express 5 (`port 4000`) | Java 17 + Spring Boot 3.x Web (`spring-boot-starter-web`) |
| Validation | Zod (`validateBody`/`Query`/`Params`) | Bean Validation (`jakarta.validation`) + custom cross-field validators (`minPrice <= maxPrice`, `from <= to`) |
| Persistence & Migrations | Prisma 7 + SQL migrations | Spring Data JPA / Hibernate + **Flyway** (`ddl-auto=validate`) with `BigDecimal` money & `OffsetDateTime` |
| Concurrency | Prisma `updateMany` inside `$transaction` | Native/JPQL atomic conditional `@Modifying @Query` (`UPDATE events SET available_seats = available_seats - :tickets WHERE ...`) inside `@Transactional` (or `PESSIMISTIC_WRITE` lock) |
| Auth & RBAC | `jsonwebtoken` (`HS256`) + `bcrypt` + Express middleware | Spring Security 6 stateless filter (`OncePerRequestFilter`) + `BCryptPasswordEncoder` + `@PreAuthorize("hasRole('ADMIN')")` |
| Error Handling | Express 4-arg `errorHandler` | `@RestControllerAdvice` (`GlobalExceptionHandler`) matching `{ error: { code, message, details? } }` JSON shape |
| Health & Metrics | Custom `/health` (`{ status, database }`) | Spring Boot Actuator (`/actuator/health`) + preserved `/health` endpoint for existing frontend/Render compatibility |
| OpenAPI Docs | None currently | `springdoc-openapi-starter-webmvc-ui` |

### Key Migration Risks
1. **Technology restriction risk (High):** Switching Express/TS → Spring Boot violates Incubyte's written backend technology allowlist unless explicitly approved.
2. **Contract drift breaking React 19 SPA (High):** Renaming JSON envelope keys (`{ booking }`, `{ event }`, `{ data, pagination }`, `tickets`, `unitPrice`, `totalPrice`) or `400 VALIDATION_ERROR` shape `{ error: { code, message, details } }` breaks `frontend/src/services/api.ts` and `apiClient.ts`.
3. **Hibernate vs PostgreSQL `updateMany` pitfall (Medium):** Calling JPA `.save()` after `@Modifying` queries without `clearAutomatically = true` or `@Lock(PESSIMISTIC_WRITE)` can read stale persistence-context `Event` state and fail concurrency tests.
4. **Timezone / ISO offset serialization (Medium):** React sends ISO-8601 UTC (`...Z`) and parses `Date` strings; Jackson must serialize `OffsetDateTime`/`Instant` as ISO-8601 strings (`WRITE_DATES_AS_TIMESTAMPS = false`).
5. **Maven missing locally (Medium):** Requires adding Maven Wrapper (`./mvnw`) or installing Maven + verifying Testcontainers/Docker works smoothly with PostgreSQL.
6. **Flyway on existing Neon database (Medium):** If deploying to the same Neon database already containing Prisma's `_prisma_migrations` table, Flyway needs `baseline-on-migrate=true` or a dedicated schema/fresh database.
