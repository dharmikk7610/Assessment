# Phase 0 — Phased Migration Plan (Node/Express → Spring Boot 3.x)

> **Prerequisite Decision Before Phase 1:** Confirm whether Incubyte explicitly permits **Java 17 + Spring Boot 3.x** (written assessment rules list only Node/TS Express/NestJS, Python Django/FastAPI, and Ruby on Rails). Also decide target directory layout (e.g., `backend-spring/` alongside `backend/` until parity is verified, then switching deployment pointers cleanly).

---

## Recommended Spring Boot Architecture

```text
backend-spring/
├── pom.xml (or Maven Wrapper ./mvnw)
├── src/main/resources/
│   ├── application.yml
│   ├── application-local.yml
│   ├── application-prod.yml
│   └── db/migration/
│       └── V1__init_schema.sql      (users, events, bookings, audit_logs + CHECK constraints + indexes)
└── src/main/java/com/eventbooking/
    ├── EventBookingApplication.java
    ├── config/          (SecurityConfig, CorsConfig, OpenApiConfig, ClockConfig, RateLimitConfig)
    ├── controller/      (HealthController, AuthController, EventController, BookingController, AdminController)
    ├── service/         (AuthService, EventService, BookingService, AdminService, AuditLogService)
    ├── repository/      (UserRepository, EventRepository, BookingRepository, AuditLogRepository)
    ├── entity/          (User, Event, Booking, AuditLog, Role, BookingStatus, AuditAction, AuditEntityType)
    ├── dto/request/     (RegisterRequest, LoginRequest, CreateEventRequest, UpdateEventRequest, AddSeatsRequest, BookTicketsRequest)
    ├── dto/response/    (ErrorResponse, PaginatedResponse, AuthResponse, EventDto, BookingDto, AdminStatsDto, ...)
    ├── mapper/          (explicit pure mapper methods; no magic reflection surprises)
    ├── exception/       (AppException hierarchy + GlobalExceptionHandler)
    └── security/        (JwtService, JwtAuthenticationFilter, CustomUserDetailsService, SecurityErrorHandlers)
```

---

## Phase-by-Phase Execution Plan (Strict RED → GREEN → REFACTOR)

| Phase | Scope | Deliverables & Tests Written First | Priority | Effort Estimate |
|---|---|---|---|---|
| **Phase 0** *(Done)* | Audit & Planning | `MIGRATION_AUDIT.md`, `MIGRATION_PLAN.md`, `API_MAPPING.md`; compliance & tool check | Mandatory | Completed |
| **Phase 1** | Spring Boot Foundation | `backend-spring/` with Maven Wrapper (`Java 17`, Spring Boot `3.4.x`), Web/JPA/Security/Validation/Actuator/Flyway/Testcontainers, `/health` (`{ status, database }`) + Swagger UI, initial `@SpringBootTest` + MockMvc health tests | P0 | Small (~1 session) |
| **Phase 2** | DB Schema & Entities | Flyway `V1__init_schema.sql` mirroring exact PostgreSQL tables, indexes, `ON DELETE RESTRICT`/`SET NULL`, and `CHECK` constraints; JPA entities (`BigDecimal`, `OffsetDateTime`, `@Version`/UUID); Testcontainers persistence/constraint tests | P0 | Small (~1 session) |
| **Phase 3** | Auth & Security | BCrypt hashing, JJWT (`HS256` + claim verification), `JwtAuthenticationFilter`, CORS allowlist (`CorsConfig`), 401/403 JSON security handlers, rate limiting (`Bucket4j` / filter) on auth & mutations; unit + MockMvc + integration tests | P0 | Medium (~1–2 sessions) |
| **Phase 4** | Event Management | CRUD, `/search` via JPA `Specification` (with escaped `%`/`_` LIKE matching, date/price validation), atomic `add-seats`, past-event & booking-delete guards; unit + controller + PostgreSQL integration tests | P0 | Medium (~1–2 sessions) |
| **Phase 5** | Booking Engine | Atomic SQL `@Modifying` `UPDATE` (`available_seats >= tickets AND event_date_time > :now`) inside `@Transactional`, `BigDecimal` multiplication (`unitPrice` snapshot), deleted-user `DataIntegrityViolationException` (`401`), single-restore cancellation; multi-threaded PostgreSQL race tests (`ExecutorService` + `CountDownLatch`) | P0 | Medium–High (~2 sessions) |
| **Phase 6** | Admin & Audit APIs | `AuditLogService` (sensitive key redaction), `dashboard/stats`, `/api/admin/events`, `/users*`, `/bookings*`, `/activity-logs` with `ADMIN`-only protection; unit + integration tests | P1 | Medium (~1–2 sessions) |
| **Phase 7** | React Integration | Point local `frontend/.env` (`VITE_API_BASE_URL=http://localhost:8080` or Vite proxy) to Spring Boot; verify all user + admin flows and run `79/79` Vitest tests + browser E2E checks | P0 | Small (~1 session) |
| **Phase 8** | Quality & Security Review | Full JUnit/Testcontainers + Vitest runs, Checkstyle/Spotless formatting, strict security header & error leakage audit, dead-code cleanup | P1 | Small (~1 session) |
| **Phase 9** | Docker & Cloud Deployment | Multi-stage Maven → JRE `Dockerfile`, `docker-compose.yml` update, Render/Neon Flyway check (`DIRECT_URL`/non-pooler migration config), live smoke checks | P1 | Small–Medium (~1 session) |
| **Phase 10** | Documentation & Submission | `README.md`, `ARCHITECTURE.md`, `DATABASE_DESIGN.md`, `API_DOCUMENTATION.md`, `TESTING.md`, `AI_USAGE.md`, real screenshots, `prompts/` exports, strict Incubyte re-evaluation | P0 | Small (~1 session) |

---

## Key Architectural Decisions Explained

1. **Atomic Conditional `UPDATE` vs Pure Optimistic Locking:** Keeping an atomic conditional `UPDATE` inside `@Transactional` (mirroring the Express/Prisma design) guarantees zero overselling without retry storms under high contention on hot final tickets.
2. **Flyway Over `ddl-auto=update`:** Explicit SQL migrations guarantee all PostgreSQL `CHECK` constraints (`events_available_seats_within_total`, `bookings_tickets_positive`, etc.) exist in every environment identically.
3. **Preserve Existing JSON Contracts:** Keeping exact response shapes (`{ event }`, `{ booking }`, `{ data, pagination }`, `tickets`, `unitPrice`, `totalPrice`, `{ error: { code, message, details } }`) avoids unnecessary churn in the working React 19 UI.
4. **Side-by-Side `backend-spring/` Directory:** Building `backend-spring/` alongside `backend/` keeps the already-verified Express system intact and rollback-safe until Phase 7 integration parity passes.
