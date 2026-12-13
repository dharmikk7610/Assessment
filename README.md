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
| Spring Boot Unit + Integration (`Testcontainers`) | `cd backend-spring && ./mvnw.cmd clean test` | **43 / 43 tests passed** (20 test classes, 0 failures) |
| Spring Boot JaCoCo Coverage | `target/site/jacoco/jacoco.csv` (`100` classes) | **87.43% Instructions, 87.94% Lines, 89.42% Methods, 60.88% Branches** |
| Frontend Unit & Component Suite | `cd frontend && npm test` | **79 / 79 tests passed** (20 test files) |
| Frontend Typecheck / Lint / Format / Build | `tsc -b`, `eslint .`, `prettier --check .`, `vite build` | **All passed (0 errors)** |

---

## 8. Known Limitations

- **Screenshots:** Visual screenshots of the running UI should be captured locally (`http://localhost:8088` or `http://localhost:5173`) prior to submission.
- **Single-Instance Rate Limiting:** `RateLimitingFilter` tracks windows in a local `ConcurrentHashMap`; multi-replica cloud deployments should back buckets with a shared store such as Redis.
- **Browser E2E & Cloud Smoke Checks:** Frontend automated tests mock API responses in Vitest rather than driving Playwright against a live backend, and live cloud deployment URLs should be smoke-tested after environment provisioning.
