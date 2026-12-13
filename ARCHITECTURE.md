# System Architecture (Spring Boot 3 + React 19)

## 1. High-Level Topology

```mermaid
flowchart LR
  Browser["React 19 + Tailwind SPA (Vite :5173 / Nginx :8088)"] -->|"/api/* + /health"| Filters["Spring Security Filter Chain (CORS, Headers, RateLimitingFilter, JwtAuthenticationFilter)"]
  Filters -->|"Validation & Method Security"| Controllers["Thin REST Controllers"]
  Controllers -->|"Use Cases & Transaction Boundaries"| Services["Domain Services + Clock Injection"]
  Services -->|"JPA Repositories + Specifications + Pessimistic Locks"| Postgres[("PostgreSQL 16 (Flyway V1/V2 + CHECK Constraints)")]
```

---

## 2. Layered Backend Design (`backend-spring/`)

1. **Controllers (`com.eventbooking.controller`):**
   - Thin HTTP adapters handling routing, `@Valid` / `@Validated` Bean Validation, `@PreAuthorize("hasRole('ADMIN')")`, and HTTP status mapping.
   - Zero business logic or raw SQL resides in controllers.
2. **DTOs & Validation (`com.eventbooking.dto`):**
   - Request and response DTOs are cleanly separated from JPA entities (`User`, `Event`, `Booking`, `AuditLog`) so database entities and password hashes are never serialized.
   - Mutating payloads extend `StrictRequest` (`@JsonAnySetter` + `@AssertTrue`) to reject unknown client fields (such as client-supplied `unitPrice`, `totalSeats`, or `availableSeats`), and Jackson disables float-to-int coercion (`accept-float-as-int: false`).
   - `RegisterRequest` and `LoginRequest` trim and lowercase emails cleanly before validation.
3. **Services & Transactions (`com.eventbooking.service`):**
   - `AuthService`, `EventService`, `BookingService`, `AdminService`, `AuditLogService`, and `DatabaseHealthService`.
   - Inject `java.time.Clock` (`ClockConfig`) for deterministic time-based tests (token expiry, past-event checks, 30-day timeline cutoffs).
   - Monetary math uses `BigDecimal` scaled cleanly to 2 decimal places (`HALF_UP`).
4. **Repositories & Specifications (`com.eventbooking.repository`):**
   - Spring Data JPA repositories with PostgreSQL row-level locking (`LockModeType.PESSIMISTIC_WRITE`), JPA `Specification` builders sharing `LikePatternHelper` (`!` escaping for `%`, `_`, `!`), `@EntityGraph` fetch joins (`findByUserIdOrderByBookingDateTimeDescIdDesc`, `BookingRepository.findAll`, `AuditLogRepository.findAll`), and batch `GROUP BY` aggregate projections to prevent N+1 queries.
5. **Security & Global Error Handling (`com.eventbooking.security`, `com.eventbooking.exception`):**
   - `RateLimitingFilter` throttles `POST /api/auth/{login,register}` and `POST /api/{events/*/book,bookings/*/cancel}` by `request.getRemoteAddr()` with bounded memory eviction and `429 Retry-After`.
   - `JwtAuthenticationFilter` parses `HS256` tokens cleanly via `JwtService` (`jjwt 0.12.6`), validating key length (`>= 32` bytes) and positive expiration on startup.
   - `GlobalExceptionHandler` translates `AppException`, validation errors, JSON errors, `AccessDeniedException`, and `DataIntegrityViolationException` into `{ "error": { "code", "message", "details?" } }`.

---

## 3. Booking Concurrency & Lock Ordering

- **Ticket Booking (`POST /api/events/{id}/book`):** Acquires a `PESSIMISTIC_WRITE` row lock (`SELECT ... FOR UPDATE`) on the target `events` row inside `@Transactional`. Concurrent booking threads serialize on that row, check `eventDateTime > now` and `availableSeats >= tickets`, decrement seats via `Event.reserveSeats(tickets)`, persist the `Booking` with snapshot prices, and commit atomically.
- **Seat Additions (`POST /api/events/{id}/add-seats`):** Acquires `PESSIMISTIC_WRITE` on `events`, rejects started events (`409 EVENT_STARTED`) and sums above `1,000,000` (`409 SEAT_LIMIT_EXCEEDED`), and increments both `totalSeats` and `availableSeats`.
- **Cancellation (`POST /api/bookings/{id}/cancel`):** Acquires `PESSIMISTIC_WRITE` on `bookings` first, verifies ownership (`403 NOT_BOOKING_OWNER`), non-cancelled status (`409 ALREADY_CANCELLED`), and upcoming event timestamp (`409 EVENT_STARTED`), then locks `events` (`PESSIMISTIC_WRITE`) to restore seats via `Event.releaseSeats(tickets)`.
- **Deadlock Freedom:** `book` and `addSeats` lock only `events` (and insert new rows into `bookings`); `cancel` locks `bookings` then `events`. Because no flow locks `events -> bookings`, lock acquisition is strictly ordered and deadlock-free.
