# Testing Strategy & Verified Results

## 1. TDD Workflow & Test Architecture

Every Spring Boot feature in `backend-spring/` followed Red → Green → Refactor cycles:
1. Write failing unit, controller (`@WebMvcTest`), or real PostgreSQL (`@DataJpaTest` / `@SpringBootTest` + Testcontainers `postgres:16-alpine`) tests first.
2. Confirm compilation or assertion failure (`RED`).
3. Write the smallest clean implementation (`GREEN`).
4. Refactor shared logic (`LikePatternHelper`, `StrictRequest`, entity invariants) and re-run the full suite.

---

## 2. How to Run Tests

### Spring Boot Backend (`event-ticket-booking/backend-spring/`)
> **Prerequisite:** Java 17 (`JAVA_HOME` set) and Docker Desktop running (for Testcontainers PostgreSQL).

```powershell
cd backend-spring
./mvnw.cmd clean test       # Runs all unit, slice, and Testcontainers integration tests + generates JaCoCo report
./mvnw.cmd package          # Tests + packages executable Spring Boot JAR
```
JaCoCo HTML/CSV coverage report is output to `backend-spring/target/site/jacoco/`.

### React Frontend (`event-ticket-booking/frontend/`)
```bash
cd frontend
npm test            # Vitest + React Testing Library suite
npm run typecheck   # tsc -b
npm run lint        # ESLint
npm run format:check
npm run build       # Vite production bundle
```

---

## 3. Verified Execution Summary

### Spring Boot Backend (`./mvnw.cmd clean test`, 23 test classes — **47 / 47 PASS**)
| Test Class | Scope | Result |
|---|---|---|
| `AdminSeedRunnerTest` | Default admin startup seeding idempotency & RBAC role | 1 / 1 PASS |
| `DatabaseUrlEnvironmentPostProcessorTest` | Normalizes `postgres://`/`postgresql://` `DATABASE_URL` into JDBC + decoded credentials | 2 / 2 PASS |
| `LegacyPrismaMigrationIntegrationTest` | Verifies Flyway V3 schema compatibility against `postgres:16-alpine` preserving existing rows | 1 / 1 PASS |
| `CustomUserDetailsServiceTest` | UserDetails lookup & missing user exception handling | 1 / 1 PASS |
| `JwtServiceTest` | HS256 signing, clock expiration, `alg=none`/tamper rejection, weak secret fail-fast | 4 / 4 PASS |
| `RateLimitingFilterTest` | Fixed-window IP throttling, trailing-slash normalization, `429 Retry-After`, window reset | 1 / 1 PASS |
| `GlobalExceptionHandlerTest` | `409 RESOURCE_BUSY` lock contention handling, constraint leaf field extraction, `403`/`404`/`500` mapping | 2 / 2 PASS |
| `AuthServiceTest` | Email normalization, `Role.USER` forcing, `409 EMAIL_TAKEN`, uniform `401`, audit logging | 3 / 3 PASS |
| `EventServiceTest` | Duplicate event code, past date guard, started event update guard, delete w/ bookings, seat cap | 4 / 4 PASS |
| `BookingServiceTest` | `BigDecimal` snapshot math, deleted-user `401`, insufficient seats, ownership & double-cancel guards | 3 / 3 PASS |
| `AdminServiceTest` | Dashboard KPI math (excluding cancelled revenue), missing user/booking `404` | 2 / 2 PASS |
| `HealthControllerTest` | `/health` `200 ok/up` vs `503 degraded/down` | 2 / 2 PASS |
| `AuthControllerTest` | Registration/login HTTP status, validation details, password omission | 3 / 3 PASS |
| `EventControllerTest` | Public listing, range checks, `ADMIN` RBAC (`401`/`403`), strict `PUT` field rejection | 2 / 2 PASS |
| `BookingControllerTest` | Route auth, strict integer quantity validation (`1.5`, `0`, extra keys), `/bookings/me`, `/cancel` | 2 / 2 PASS |
| `AdminControllerTest` | `ADMIN` RBAC across all admin endpoints, date-range validation, envelopes | 2 / 2 PASS |
| `PersistenceAndConstraintsTest` | Flyway V1/V2 + Hibernate validation, unique constraints, PostgreSQL `CHECK` constraints, JSONB | 3 / 3 PASS |
| `EventBookingApplicationTests` | Full Spring Boot context + Testcontainers Postgres startup | 1 / 1 PASS |
| `AuthIntegrationTest` | End-to-end register/login, role elevation immunity, sensitive audit key stripping | 2 / 2 PASS |
| `EventIntegrationTest` | End-to-end CRUD, escaped `100%` LIKE search, empty `PUT`/duplicate code rejection, 5-thread `add-seats` atomicity | 1 / 1 PASS |
| `BookingIntegrationTest` | Snapshot immutability, deleted-user JWT `401`, non-owner `403`, post-start `409`, 6-thread oversell prevention, 4-thread single restore | 2 / 2 PASS |
| `AdminIntegrationTest` | Real PostgreSQL KPIs, `sold_out` filter, user spend, booking UUID search, audit log filtering | 1 / 1 PASS |
| `SecurityHardeningIntegrationTest` | Security headers, strict CORS allowlist, concurrent `DELETE` vs `book` referential safety | 2 / 2 PASS |

### Fresh Backend JaCoCo Coverage (`target/site/jacoco/jacoco.csv`, 101 classes)
- **Instructions:** `89.72%` (`5734 / 6391`)
- **Lines:** `90.16%` (`1246 / 1382`)
- **Methods:** `91.23%` (`364 / 399`)
- **Branches:** `63.90%` (`285 / 446`)

### Frontend Checks (`npm test` + static/build checks)
- **Vitest + React Testing Library:** **20 / 20 test files, 80 / 80 tests passed**
- **Typecheck (`tsc -b`), ESLint, Prettier, Vite Build:** All passed (`0` errors)

### Integration & Container Smoke Verifications
- **Live Vite Proxy (`127.0.0.1:5173`) → Spring Boot JAR (`127.0.0.1:8081`) → PostgreSQL (`ticketing_spring`):** Verified `/health`, seeded admin login, event creation, user registration, booking (`BOOKED_TOTAL=151.00`), booking history, cancellation (`CANCELLED`), and admin stats.
- **Docker Compose (`docker-compose.spring.yml`):** Built multi-stage `backend-spring` + Nginx `frontend` images and verified `GET http://127.0.0.1:8088/health` (`200`), SPA HTML (`200`), `/api/events` (`200`), and `/api/auth/register` (`201`).
