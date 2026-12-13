# AI Usage & Engineering Judgment Disclosure

## 1. AI Tools Used
- **Claude Code:** Used in earlier sessions on the original Express/Prisma/TypeScript repository.
- **Antigravity AI Coding Assistant:** Used for auditing the Express + React project, implementing the React 19 UI + Admin SaaS dashboard, and migrating the backend incrementally across 10 verified TDD phases into Java 17 + Spring Boot 3 (`backend-spring/`) with Docker, Compose, CI, and documentation.

---

## 2. How AI Accelerated Development vs. Human Review
- **Where AI assisted:** Generating repetitive Spring Boot DTOs, Flyway SQL migration structure, repository specifications, test scaffolding, Dockerfile/Compose templates, and technical documentation.
- **Verification discipline:** No AI-generated change was assumed correct by inspection alone; every phase followed **RED → GREEN** test verification against real **PostgreSQL 16 (Testcontainers)**, unit tests, controller slice tests (`@WebMvcTest`), local live Vite proxy smoke runs, and full multi-container Docker Compose verification.

---

## 3. Issues Caught & Corrected During Review & Testing
1. **Stack Compliance Note:** The original Incubyte written prompt explicitly listed Node.js/TypeScript, Python, or Ruby on Rails for the backend; keeping both `backend/` (Express/TypeScript) and `backend-spring/` (Java 17/Spring Boot 3, created per explicit migration request) allows transparent discussion of stack trade-offs.
2. **Spring Boot `@ConditionalOnBean` Ordering Bug (`AdminSeedRunner`):** Live E2E testing against `ticketing_spring` caught that `@ConditionalOnBean(UserRepository.class)` on a `@Configuration` class evaluated before JPA repository scanning, leaving the admin user unseeded. Fixed cleanly by switching to `ObjectProvider<UserRepository>` inside the `@Bean` method and mapping `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` explicitly.
3. **Host Port Collisions (`8080` & `8090`):** Live testing exposed Oracle XML DB on Windows port `8080` and another local service on `8090`; configured `application-local.yml` to `:8081` (preserving `${PORT:8080}` for Docker/production) and isolated Compose port `:8088`.
4. **Input Normalization & Strictness:** Caught that Hibernate `@Email` ran prior to `AuthService` whitespace trimming (`"  Asha@Example.com "` failed `400`), fixed via DTO compact constructor normalization and disabled Jackson `accept-float-as-int` so `"tickets": 1.5` is rejected (`400`) instead of truncated.
5. **Audit Metadata Sanitization:** Updated `AuditLogService` to strip sensitive keys (`password`, `token`, `secret`, `authorization`, `cookie`) completely rather than retaining keys with placeholder values.
6. **Spring Data Slice Isolation:** Removed `@Component` from `JwtAuthenticationFilter` and wired it optionally inside `SecurityConfig` so unrelated `@WebMvcTest` slices (like `HealthControllerTest`) remain decoupled.
7. **Transaction Rollback Safety:** Kept `AuthService.login` non-transactional across `AuditLogService.record` so `LOGIN_FAILED` audit records persist even when `UnauthorizedException` is thrown.

---

## 4. Transcripts Note
- Original prompt transcripts belong in [`prompts/`](prompts/) and must be exported manually from the developer's respective AI client sessions; no fabricated transcripts are stored or claimed here.
