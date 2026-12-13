# Event Ticket Booking System

Full-stack **Event Ticket Booking System** engineered with **Java 17, Spring Boot 3.5, Spring Security, Spring Data JPA, Flyway, PostgreSQL 16, React 19, TypeScript, Vite, and Tailwind CSS**.

---

## 1. Problem Statement & Core Engineering Goals

Event ticketing systems must guarantee strict correctness and consistency under concurrent traffic:
- Prevent ticket overselling when multiple users book limited inventory simultaneously.
- Preserve immutable booking price snapshots (`unitPrice`, `totalPrice`) computed server-side using `BigDecimal`, even if event prices change later.
- Enforce role-based authorization (`USER` vs `ADMIN`) independently on every backend endpoint.
- Maintain atomic seat counts and prevent duplicate cancellations across concurrent requests.

---

## 2. Key Features

### Authentication & Security
- User registration (`USER` role enforced server-side; pre-validation email trimming & lowercasing; BCrypt password hashing with 72-byte limit).
- HS256 JWT authentication via `jjwt` (`1h` default expiration) with startup secret-strength validation (`>= 32` bytes) and uniform `401 INVALID_CREDENTIALS` responses.
- Deleted-user valid-JWT guard returning `401 USER_NOT_FOUND` rather than unhandled foreign-key `500` errors.
- Per-IP fixed-window `RateLimitingFilter` (`429 RATE_LIMIT_EXCEEDED` + `Retry-After`) on authentication and booking/cancellation mutations, strict CORS allowlist, and HTTP security headers (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`).

### Event Discovery & Management
- Public paginated catalog of upcoming events (`GET /api/events`), plus multi-criteria escaped `LIKE` search (`GET /api/events/search`) by `name`, `venue`, `category`, date range, and price range.
- Admin-only event creation (`POST /api/events`), updates (`PUT /api/events/{id}`, blocked once started, excluding seat totals), booking-protected deletion (`DELETE /api/events/{id}`, returning `409 EVENT_HAS_BOOKINGS`), and pessimistic-locked atomic seat additions (`POST /api/events/{id}/add-seats`, capped at `1,000,000`).
- Strict JSON payload validation (`StrictRequest` rejecting unknown client properties and `accept-float-as-int: false` rejecting fractional quantities).

### Booking & Cancellation Engine
- Transaction-safe booking (`POST /api/events/{id}/book`) using `PESSIMISTIC_WRITE` row locking on `events`, rejecting past/started events and insufficient inventory without mutating seats.
- Personal paginated booking ledger (`GET /api/bookings/me`) fetched with `@EntityGraph` to avoid N+1 queries.
- Owner-only pre-event cancellation (`POST /api/bookings/{id}/cancel`) with ordered `bookings -> events` pessimistic locks ensuring deadlock freedom and single seat restoration.

### Admin SaaS Dashboard & Audit Trail
- **Overview (`/admin`):** Live PostgreSQL KPIs (`totalUsers`, `totalEvents`, `upcomingEvents`, `pastEvents`, `confirmedBookings`, `cancelledBookings`, `totalTicketsSold`, upcoming `availableSeats`, and snapshot `bookingRevenue`), status distribution, top-8 event popularity, 30-day timeline, and recent activity feeds (`GET /api/admin/dashboard/stats`).
- **Events, Users & Bookings Management (`/admin/events`, `/admin/users`, `/admin/bookings`):** Paginated, searchable admin tables with detail inspection, user booking histories, and credential exclusion.
- **Activity Logs (`/admin/activity-logs`):** Append-only security and operational audit trail (`AuditLogService`) stripping sensitive keys (`password`, `token`, `secret`, `authorization`, `cookie`).

---

## 3. Technology Stack

- **Backend (`backend-spring/`):** Java 17, Spring Boot 3.5.16, Spring Web, Spring Data JPA (Hibernate 6), Spring Security, Bean Validation, Flyway, PostgreSQL 16, `jjwt` 0.12.6, SpringDoc OpenAPI / Swagger UI (`2.8.17`).
- **Backend Testing & Coverage:** JUnit 5, Mockito, MockMvc, Testcontainers (`postgres:16-alpine`), JaCoCo (`0.8.12`).
- **Frontend (`frontend/`):** React 19.2, TypeScript 5.9, Vite 7.3, Tailwind CSS 4, React Router 7.18, Axios, Vitest 5.1, React Testing Library.
- **Infrastructure & CI:** Docker, Docker Compose, Nginx 1.27, GitHub Actions.

---

## 4. Architecture & Documentation

```mermaid
flowchart LR
  Browser["React 19 + Tailwind SPA (Vite / Nginx)"] -->|"/api/* + /health"| Security["Spring Security Chain (CORS, Headers, RateLimit, JWT)"]
  Security -->|"Bean Validation + @PreAuthorize"| Controllers["Thin REST Controllers"]
  Controllers -->|"Transactional Services + Clock"| Services["Service Layer"]
  Services -->|"JPA Repositories + Specifications + PESSIMISTIC_WRITE"| Postgres[("PostgreSQL 16 + Flyway")]
```

- [Architecture & Concurrency Design](ARCHITECTURE.md)
- [Database Schema & Constraints](DATABASE_DESIGN.md)
- [API Reference](API_DOCUMENTATION.md)
- [Testing Guide & Verified Coverage](TESTING.md)
- [AI Usage Documentation](AI_USAGE.md)

---

## 5. Folder Structure

```text
event-ticket-booking/
├── .github/workflows/ci.yml              # Spring Boot + Frontend CI pipeline
├── .github/workflows/deploy-frontend-vercel.yml
├── docker-compose.yml                    # Full-stack PostgreSQL 16 + Spring Boot + Nginx
├── backend-spring/                       # Java 17 / Spring Boot 3.5 API (Maven Wrapper)
│   ├── Dockerfile
│   ├── .env.example
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/eventbooking/{config,controller,dto,entity,exception,mapper,repository,security,service}
│       ├── main/resources/db/migration/  # Versioned Flyway SQL migrations
│       └── test/java/com/eventbooking/{config,controller,integration,repository,security,service}
└── frontend/                             # React 19 + TypeScript + Tailwind SPA + Vitest suite
    ├── Dockerfile
    ├── nginx.conf
    ├── .env.example
    ├── src/
    └── tests/
```

---

## 6. Quick Start

### Option A — Full-Stack Docker Compose (Recommended)
```bash
docker compose up -d --build
```
- **Frontend (Nginx):** `http://localhost:8088`
- **Spring Boot API:** `http://localhost:8082` (Health: `GET http://localhost:8082/health`)
- **PostgreSQL 16:** `localhost:5435`
- Tear down containers and volumes: `docker compose down -v`

### Option B — Local Development (`local` profile on `:8081` + Vite `:5173`)
1. Ensure PostgreSQL is running (e.g., port `5434`, database `ticketing_spring`).
2. Configure environment variables using [`backend-spring/.env.example`](backend-spring/.env.example) as a reference (`SPRING_DATASOURCE_URL` or `DATABASE_URL`, `JWT_SECRET`, optional `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`).
3. Start the Spring Boot backend (requires JDK 17):
   ```bash
   cd backend-spring
   SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run
   ```
   _(Windows PowerShell: `$env:JAVA_HOME='C:\Program Files\Java\jdk-17'; $env:SPRING_PROFILES_ACTIVE='local'; ./mvnw.cmd spring-boot:run`)_
4. Start the React frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Vite proxies `/api` and `/health` to `http://127.0.0.1:8081` by default (overridable via `VITE_DEV_PROXY_TARGET`).

---

## 7. Verified Test & Quality Results

| Component | Command | Observed Result |
|---|---|---|
| Spring Boot Unit + Integration (`Testcontainers`) | `cd backend-spring && ./mvnw.cmd clean test` | **47 / 47 tests passed** (23 test classes, 0 failures) |
| Spring Boot JaCoCo Coverage | `target/site/jacoco/jacoco.csv` (`101` classes) | **89.72% Instructions, 90.16% Lines, 91.23% Methods, 63.90% Branches** |
| Frontend Unit & Component Suite | `cd frontend && npm test` | **80 / 80 tests passed** (20 test files) |
| Frontend Typecheck / Lint / Format / Build | `tsc -b`, `eslint .`, `prettier --check .`, `vite build` | **All passed (0 errors)** |

---

## 8. Application Screenshots

### Events Discovery Dashboard & Filters
![StagePass Events Discovery Dashboard](docs/screenshots/events-dashboard.jpg)

### Event Details & Ticket Booking
![StagePass Event Details and Booking](docs/screenshots/event-booking.png)

### Admin Overview Dashboard (PostgreSQL KPIs, Charts & Audit Feed)
![StagePass Admin Overview Dashboard](docs/screenshots/admin-overview.png)

### Admin Events Management
![StagePass Admin Events Management](docs/screenshots/admin-events.png)

---

## 9. Known Limitations

- **External Prompt Exports:** This repository includes the full unedited Antigravity (Gemini) session log in [`prompts/`](prompts/). Any earlier standalone ChatGPT or Claude web sessions run outside the IDE require manual export into `prompts/` before final submission.
- **Single-Instance Rate Limiting:** `RateLimitingFilter` tracks windows in a local `ConcurrentHashMap`; multi-replica cloud deployments should back buckets with a shared store such as Redis.
- **Browser E2E & Cloud Smoke Checks:** Frontend automated tests mock API responses in Vitest rather than driving Playwright against a live backend, and live cloud deployment URLs should be smoke-tested after environment provisioning.

---

## My AI Usage

For full details, verification logs, and session context, see [AI_USAGE.md](AI_USAGE.md) and the exported session log directory [`prompts/`](prompts/).

### A. AI Tools Used
Only the following AI tools were used while designing, implementing, debugging, and documenting this project:
- **ChatGPT:** Used outside the repository to clarify backend design concepts, edge cases, and Spring Boot / PostgreSQL / concurrency behavior.
- **Claude:** Used in earlier sessions for initial TDD task breakdown, validator/service scaffolding, and unit/integration test drafting prior to the Spring Boot backend migration.
- **Gemini (Antigravity):** Used for codebase auditing, React 19 UI and Admin Dashboard refactoring, migrating the backend incrementally to Java 17 / Spring Boot 3.5 (`backend-spring/`), diagnosing Docker/Render/Neon issues, and updating project documentation.

### B. How I Used AI
- **Understanding Requirements & Architecture:** Broke down ticket-booking rules (price snapshots, pre-start cancellation, deleted-user JWTs, seat limits) and reviewed the `Controller → Service → Repository` layered architecture with DTO boundaries (`StrictRequest`).
- **Spring Boot, Security, JPA & PostgreSQL:** Generated initial scaffolding for Spring Security (`JwtService`, `JwtAuthenticationFilter`, `RateLimitingFilter`), Flyway SQL migrations (`V1`–`V3`), JPA specifications (`LikePatternHelper`), and typed aggregate projections (`AdminService`).
- **Automated Testing:** Drafted Red → Green → Refactor test cases across JUnit 5, Mockito, `@WebMvcTest`, PostgreSQL Testcontainers (including multi-threaded oversell and concurrent cancel checks), and React Testing Library / Vitest.
- **Frontend Review:** Reviewed React 19 context/route guards (`AuthContext`, `ProtectedRoute`, `AdminRoute`), typed Axios client (`apiClient`), and responsive Tailwind admin tables.
- **Debugging & Infrastructure:** Investigated Hibernate schema validation errors, Flyway baseline behavior on Neon, JDBC URL parsing (`DatabaseUrlEnvironmentPostProcessor`), local Windows port conflicts (`:8080` / `:8090`), and Docker Compose / Nginx reverse-proxy setup.
- **What I Decided & Controlled Myself:** Enforced keeping Spring Boot modular without over-engineering, chose deadlock-ordered `PESSIMISTIC_WRITE` row locking (`bookings -> events`), preserved exact JSON API compatibility with the React frontend, rejected unverified claims/metrics, and explicitly audited weaknesses rather than hiding gaps.

### C. Human Review and Responsibility
- AI-generated code and configuration were **not accepted blindly**; every file was inspected against project requirements and Incubyte coding standards.
- Edge cases (such as fractional ticket inputs `"tickets": 1.5`, deleted users presenting valid JWTs, `LIKE` wildcard `%`/`_` escaping, and locking order) were verified explicitly with unit, slice, or PostgreSQL Testcontainers tests.
- All automated checks that are reported (`./mvnw.cmd clean test`, Vitest `npm test`, `tsc -b`, `eslint`, `prettier --check`, local Vite proxy, and Docker Compose builds) were executed directly to validate behavior; items not yet run against live cloud infrastructure (such as live Render/Vercel runtime after commit `5939cc2`) are explicitly marked unverified rather than assumed.
- Incorrect or incomplete AI-generated output was caught and fixed before acceptance (examples are documented below). I take full ownership of the final codebase, security, correctness, and maintainability.

### D. Reflection: How AI Impacted My Workflow
- **Speed & Exploration:** AI significantly accelerated boilerplate-heavy parts of the React SaaS dashboard, DTO mapping, and Spring Boot migration while helping me explore unfamiliar Spring Boot 3.5 / Hibernate 6 / Testcontainers mechanics quickly.
- **Limitations Encountered:** AI suggestions missed several subtle runtime failures until real tests and container runs caught them — including `@ConditionalOnBean(UserRepository.class)` evaluating too early on a `@Configuration` class (`AdminSeedRunner`), Hibernate `@Email` validating untrimmed strings before service normalization, `AuditLogService` keeping sensitive keys as `"[REDACTED]"` instead of omitting them, Mockito returning `null` when `.save()` wasn't stubbed, and `application-prod.yml` failing on Render's `postgresql://` `DATABASE_URL` and Neon's existing custom enum types.
- **Why Engineering Judgment Matters:** AI can write plausible-looking code quickly, but verifying lock behavior under real concurrency, protecting secrets, testing negative paths, and honestly auditing what is or isn't verified remains strictly the developer's responsibility.

### Git Co-Author Policy & History Note
- **Existing History (`520b817` – `f5e7c5b`):** Existing commits were preserved intact without rewriting, amending, or fabricating historical metadata. Those commits do not currently include `Co-authored-by:` trailers (earlier AI attribution trailers were stripped prior to establishing this policy).
- **Future AI-Assisted Commits:** A reusable commit template ([`.gitmessage`](.gitmessage)) has been added at the repository root. Enable it locally with:
  ```bash
  git config commit.template .gitmessage
  ```
  All future AI-assisted commits will include two blank lines followed by a truthful `Co-authored-by:` trailer using verified tool attribution only when that tool genuinely contributed.
