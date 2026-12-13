# AI Usage Documentation

This document records confirmed AI tool usage, verification practices, and developer ownership for the **Event Ticket Booking System**, consistent with the `My AI Usage` section in [README.md](README.md).

---

## 1. AI Tools

Only the following AI tools were used during development of this project:

- **ChatGPT:** External Q&A for requirement clarification, edge-case brainstorming, REST/DTO conventions, and PostgreSQL concurrency concepts.
- **Claude:** Earlier session assistance with TDD task breakdown and initial backend service/test drafting prior to migrating the backend to Spring Boot.
- **Gemini (Antigravity):** Repository auditing, React 19 UI/Admin dashboard development, 10-phase TDD migration of the backend to Java 17 + Spring Boot 3.5 (`backend-spring/`), Docker/CI setup, Render/Neon troubleshooting, and documentation updates.

---

## 2. Development Activities

AI tools assisted across the following concrete project activities (with human direction, review, and test verification):

1. **Architecture & API Design:** Structured `Controller → Service → Repository` layers in `backend-spring/`, separated persistence entities from public DTOs, and preserved exact JSON response envelopes required by the React frontend.
2. **Database & Migrations:** Drafted Flyway migrations (`V1__baseline.sql`, `V2__create_core_tables.sql`, `V3__normalize_legacy_prisma_enums.sql`) enforcing `CHECK` constraints, `NUMERIC` money columns, `ON DELETE RESTRICT` booking foreign keys, and `ddl-auto: validate`.
3. **Concurrency & Business Rules:** Designed and tested `PESSIMISTIC_WRITE` row locking with deadlock-free lock ordering (`bookings -> events` in cancellation vs `events` in booking/add-seats), pre-start cancellation/update checks, and `BigDecimal` snapshot calculations.
4. **Security & Validation:** Implemented `JwtService` (`HS256` with startup secret/expiry checks), BCrypt password hashing, forced `USER` role registration, `@PreAuthorize("hasRole('ADMIN')")`, per-IP `RateLimitingFilter`, `StrictRequest` unknown-field rejection, Jackson `accept-float-as-int: false`, and audit log key sanitization.
5. **Testing & Debugging:** Built JUnit 5, Mockito, `@WebMvcTest`, PostgreSQL Testcontainers, and Vitest/RTL test suites; diagnosed `AdminSeedRunner` bean initialization order, Render `DATABASE_URL` (`postgresql://` vs `jdbc:postgresql://`) startup failures, Neon enum column compatibility, and local Windows port conflicts (`:8080`, `:8090`).
6. **Frontend & Infrastructure:** Reviewed React 19 TypeScript types, Vite proxy configuration, Nginx reverse-proxy rules, multi-stage `Dockerfile` builds, `docker-compose.yml`, and GitHub Actions CI workflows.

---

## 3. Representative Prompts & Unedited Session Logs

The complete, unedited Antigravity (**Gemini**) conversation log from this project is archived in [`prompts/antigravity-gemini-session.jsonl`](prompts/antigravity-gemini-session.jsonl) (with only credentials, tokens, database host/user identifiers, and local machine paths redacted; see [`prompts/README.md`](prompts/README.md)). Complete chat exports from earlier external **ChatGPT** and **Claude** sessions were run outside the IDE and are not archived here unless manually exported, so historical prompts from those tools are not fabricated or reconstructed.

Observed task prompts from the Spring Boot migration and verification workflow in this workspace include:
- Phased Java 17 / Spring Boot 3 migration request specifying strict Red → Green → Refactor execution, API compatibility preservation, and phase-by-phase approval before code edits.
- Render deployment troubleshooting prompt pasting the live container boot trace (`'url' must start with "jdbc"`) to diagnose environment and Neon schema compatibility.
- Strict Incubyte assessment audit and AI usage compliance review prompts requiring evidence-based verification without fabricating test coverage, deployment status, or Git metadata.

---

## 4. Human Verification

Every module, test, and configuration change went through verification before being kept:
- **Backend Automated Verification:** Executed `./mvnw.cmd clean test` (**47 / 47** tests passing across **23** test classes, including multi-threaded Testcontainers PostgreSQL booking/cancellation concurrency and legacy enum migration tests) with JaCoCo reporting (**89.72%** instructions, **90.16%** lines, **91.23%** methods, **63.90%** branches across **101** classes).
- **Frontend Automated Verification:** Executed `npm test` (`80 / 80` Vitest tests across `20` files), `tsc -b`, `eslint .`, `prettier --check .`, and `vite build`.
- **Runtime Verification:** Verified local Vite proxy (`:5173`) → Spring Boot JAR (`:8081`) → PostgreSQL end-to-end flows and Docker Compose Nginx (`:8088`) container startup/healthchecks.
- **Manual Scrutiny:** Confirmed password hashes never appear in API payloads, fractional ticket quantities (`1.5`) fail `400`, deleted-user valid JWTs return `401 USER_NOT_FOUND`, and cloud Render/Vercel live status after commit `5939cc2` was explicitly marked unverified rather than assumed.

---

## 5. Limitations and Lessons Learned

- **Bean & Framework Subtleties:** `@ConditionalOnBean(UserRepository.class)` at `@Configuration` class level silently skipped `AdminSeedRunner` during live startup until switched to `ObjectProvider<UserRepository>`; `@Email` validation fired before service-level trimming until normalized inside DTO compact constructors.
- **Security & Test Alignment:** `AuditLogService` initially masked sensitive keys as `"[REDACTED]"` rather than removing keys completely, and default Jackson config coerced floats to ints until `accept-float-as-int: false` was explicitly set.
- **Deployment Parity Assumptions:** Local Testcontainers (`V2`) hid how Neon's existing `USER-DEFINED` enum columns and Render's `DATABASE_URL` env format would behave in production until Render logs exposed `'url' must start with "jdbc"` and `information_schema` inspection exposed Prisma enum types.
- **Git & Audit Hygiene:** Squashing large multi-phase changes into commit `9407882` and omitting historical `Co-authored-by:` trailers made commit-by-commit TDD attribution harder to inspect retroactively, underscoring the value of smaller incremental commits with `.gitmessage`.

---

## 6. Developer Ownership

I take complete responsibility for the final architecture, business logic, security boundaries, database integrity, test coverage, and documentation in this repository. I can explain the reasoning, trade-offs, and failure modes behind every layer — including pessimistic locking vs optimistic locking, transaction rollbacks vs audit persistence, N+1 prevention, and production deployment configuration — independently without relying on AI tools.

### Git Co-Author Compliance Strategy
- Existing commits (`520b817` – `f5e7c5b`) remain untouched without rewriting Git history.
- Future AI-assisted commits use [`.gitmessage`](.gitmessage) (`git config commit.template .gitmessage`), placing two blank lines before a verified `Co-authored-by:` trailer **only** when that AI tool genuinely contributed to the commit.
