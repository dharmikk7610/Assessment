# Event Ticket Booking System (Spring Boot 3 + React 19)

Full-stack Event Ticket Booking System migrated from an earlier Node.js/Express prototype to a **Java 17 + Spring Boot 3.5 + PostgreSQL 16 + Flyway + Spring Security + React 19 + Tailwind CSS** architecture (`backend-spring/` + `frontend/`).

> **Architecture Note:** The legacy Node.js/Express (`backend/`) implementation has been removed after completing the Spring Boot migration and verifying frontend compatibility.

---

## 1. Problem Statement & Core Engineering Goals

Event ticketing systems must guarantee correctness under contention:
- Prevent ticket overselling when multiple users book simultaneously.
- Preserve immutable price snapshots (`unitPrice`, `totalPrice`) even if event prices change later.
- Enforce role-based access (`USER` vs `ADMIN`) independently on every backend endpoint.
- Maintain atomic seat inventory and prevent double cancellations across concurrent requests.

---

## 2. Key Features

- **Authentication & Security:** User registration (`USER` role forced), HS256 JWT login, BCrypt hashing, pre-validation email normalization, per-IP rate limiting on auth & booking mutations, security response headers (`nosniff`, `DENY`, `Referrer-Policy`), and uniform `401`/`403` JSON envelopes.
- **Event Discovery & Management:** Public upcoming event catalog, multi-criteria escaped `LIKE` search (`name`, `venue`, `category`, date range, price range), `ADMIN` CRUD, started-event update/seat-top-up guards, booking-protected deletion (`409 EVENT_HAS_BOOKINGS`), and pessimistic-locked atomic `add-seats`.
- **Booking & Cancellation Engine:** Integer ticket validation (rejects fractional values), `BigDecimal` snapshot calculations, deleted-user JWT `401 USER_NOT_FOUND` mapping, `PESSIMISTIC_WRITE` row locks preventing overselling & double restoration, owner-only pre-event cancellation.
- **Admin Dashboard & Audit Trail:** PostgreSQL-aggregated KPI dashboard (`/api/admin/dashboard/stats`), event inventory/revenue reports, credential-free user management, global booking search, and append-only audit logging (`AuditLogService`) with sensitive-key stripping.

---

## 3. Technology Stack

- **Migrated Backend (`backend-spring/`):** Java 17, Spring Boot 3.5.16, Spring Web, Spring Data JPA (Hibernate 6), Spring Security, Bean Validation, Flyway, PostgreSQL 16, `jjwt` 0.12.6, SpringDoc OpenAPI / Swagger UI (`2.8.17`).
- **Backend Testing & Coverage:** JUnit 5, Mockito, MockMvc, Testcontainers (`postgres:16-alpine`), JaCoCo (`0.8.12`).
- **Frontend (`frontend/`):** React 19.2, TypeScript 5.9, Vite 7.3, Tailwind CSS 4, React Router 7.18, Axios, Vitest 5.1, React Testing Library.
- **Containers & CI:** Docker, Docker Compose (`docker-compose.yml`), Nginx 1.27, GitHub Actions.

---

## 4. Documentation Index

- [Architecture & Concurrency Design](ARCHITECTURE.md)
- [Database Schema & Constraints](DATABASE_DESIGN.md)
- [API Reference](API_DOCUMENTATION.md)
- [Testing Guide & Verified Coverage](TESTING.md)
- [AI Usage & Engineering Review](AI_USAGE.md)
- [Migration Audit & Plan](MIGRATION_AUDIT.md) · [Migration Roadmap](MIGRATION_PLAN.md) · [API Contract Mapping](API_MAPPING.md)

---

## 5. Folder Structure

```text
event-ticket-booking/
├── .github/workflows/ci.yml        # Spring Boot, Frontend CI & Vercel deploy
├── docker-compose.yml              # Spring Boot + PostgreSQL 16 + Nginx stack
├── backend-spring/                 # Java 17 / Spring Boot 3.5 API (Maven Wrapper)
│   ├── Dockerfile
│   ├── .env.example
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/eventbooking/{config,controller,dto,entity,exception,mapper,repository,security,service}
│       ├── main/resources/db/migration/{V1__baseline.sql,V2__create_core_tables.sql}
│       └── test/java/com/eventbooking/{controller,integration,repository,security,service}
└── frontend/                       # React 19 + TypeScript + Tailwind SPA + Vitest suite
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
- Stop and remove volumes: `docker compose down -v`

### Option B — Local Development (`local` profile on `:8081` + Vite `:5173`)
1. Ensure PostgreSQL is running (e.g., port `5434`, database `ticketing_spring`).
2. Copy [`backend-spring/.env.example`](backend-spring/.env.example) to configure environment variables.
3. Run the Spring Boot backend (requires JDK 17):
   ```bash
   cd backend-spring
   SPRING_PROFILES_ACTIVE=local ./mvnw spring-boot:run
   ```
   _(Windows PowerShell: `$env:JAVA_HOME='C:\Program Files\Java\jdk-17'; $env:SPRING_PROFILES_ACTIVE='local'; ./mvnw.cmd spring-boot:run`)_
4. Run the React frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Vite proxies `/api` and `/health` automatically to `http://127.0.0.1:8081` (overridable via `VITE_DEV_PROXY_TARGET`).

---

## 7. Verified Test & Quality Results

| Component | Command | Observed Result |
|---|---|---|
| Spring Boot Unit + Integration (`Testcontainers`) | `cd backend-spring && ./mvnw.cmd clean test` | **40 / 40 tests passed** (18 test classes, 0 failures) |
| Spring Boot JaCoCo Coverage | `target/site/jacoco/jacoco.csv` | **87.21% Instructions, 87.62% Lines, 89.54% Methods, 60.94% Branches** |
| Frontend Unit & Component Suite | `cd frontend && npm test` | **79 / 79 tests passed** (20 test files) |
| Frontend Typecheck / Lint / Format / Build | `tsc -b`, `eslint .`, `prettier --check .`, `vite build` | **All passed (0 errors)** |
| Live Vite Proxy & Docker Compose Smoke Tests | Proxy `:5173 -> :8081` & Nginx `:8088 -> :8080` | **All core flows & `/health` passed** |

---

## 8. Screenshots & Known Limitations

- **Screenshots:** Visual screenshots should be captured after running the local/Docker stack (`http://localhost:8088` or `:5173`) prior to submission.
- **Known Limitations:**
  - The Spring Boot backend has been verified locally and in Docker Compose; no separate cloud Spring Boot URL has been deployed or verified yet.
  - Rate limiting (`RateLimitingFilter`) uses an in-memory per-instance window counter (suitable for single-instance deployments; multi-replica deployments would require Redis-backed buckets).
  - Prompt histories in [`prompts/`](prompts/) require manual export from external AI client sessions.
