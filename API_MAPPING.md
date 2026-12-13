# Phase 0 — API Contract Mapping (Express → Spring Boot 3)

To preserve 100% compatibility with the existing React 19 frontend (`frontend/src/services/api.ts`, `frontend/src/types/api.ts`, `frontend/src/services/apiClient.ts`), Spring Boot controllers and DTOs **must preserve the exact routes, status codes, JSON envelopes, and error format below**.

---

## Standard Envelopes & Error Format

- **Paginated list envelope:** `{ "data": [...], "pagination": { "page": 1, "limit": 10, "total": 0, "totalPages": 0 } }`
- **Error envelope:** `{ "error": { "code": "<ERROR_CODE>", "message": "<human readable message>", "details": [{ "field": "...", "message": "..." }] } }`
- **Monetary fields:** Serialized as 2-decimal strings (`"150.00"`) or exact `BigDecimal` scaled strings so `formatCurrency` / `formatMoney` / `calculatePreviewTotal` in `frontend/src/utils/format.ts` match unchanged.
- **Timestamps:** ISO-8601 UTC/offset strings (`2030-06-15T19:00:00.000Z`).

---

## Endpoint Mapping Table

| Endpoint | Auth | Existing Express Handler | Target Spring Boot Controller | Request / Query Contract | Response Contract & Status Codes |
|---|---|---|---|---|---|
| `GET /health` | Public | `app.ts` `/health` | `HealthController` (+ Actuator `/actuator/health`) | None | `200`: `{ status: "ok", database: "up" }` \| `503`: `{ status: "degraded", database: "down" }` |
| `POST /api/auth/register` | Public (rate-limited) | `AuthController.register` | `AuthController.register` | `{ name, email, password }` | `201`: `{ user }` (`USER` role forced); `400 VALIDATION_ERROR`; `409 EMAIL_TAKEN` |
| `POST /api/auth/login` | Public (rate-limited) | `AuthController.login` | `AuthController.login` | `{ email, password }` | `200`: `{ token, user }`; `401 INVALID_CREDENTIALS` |
| `GET /api/events` | Public | `EventController.list` | `EventController.listEvents` | `?page=1&limit=10&includePast=false` | `200`: `{ data: EventDto[], pagination }` |
| `GET /api/events/search` | Public | `EventController.list` | `EventController.searchEvents` | `?name&venue&category&from&to&minPrice&maxPrice&includePast&page&limit` | `200`: `{ data: EventDto[], pagination }`; `400` on invalid/inverted ranges |
| `GET /api/events/{id}` | Public | `EventController.getById` | `EventController.getEventById` | Path UUID `id` | `200`: `{ event }`; `404 EVENT_NOT_FOUND` |
| `POST /api/events` | `ADMIN` | `EventController.create` | `EventController.createEvent` | `{ eventCode, name, venue, category, description, eventDateTime, ticketPrice, totalSeats }` (reject unknown keys) | `201`: `{ event }`; `400 VALIDATION_ERROR`; `409 DUPLICATE_EVENT_CODE` |
| `PUT /api/events/{id}` | `ADMIN` | `EventController.update` | `EventController.updateEvent` | Partial of create fields **excluding** `totalSeats`/`availableSeats` | `200`: `{ event }`; `404 EVENT_NOT_FOUND`; `409 EVENT_STARTED` / `DUPLICATE_EVENT_CODE` |
| `DELETE /api/events/{id}` | `ADMIN` | `EventController.remove` | `EventController.deleteEvent` | Path UUID `id` | `204`; `404 EVENT_NOT_FOUND`; `409 EVENT_HAS_BOOKINGS` |
| `POST /api/events/{id}/add-seats` | `ADMIN` | `EventController.addSeats` | `EventController.addSeats` | `{ seats }` (`>= 1`, integer) | `200`: `{ event }`; `404 EVENT_NOT_FOUND`; `409 EVENT_STARTED` / `SEAT_LIMIT_EXCEEDED` |
| `POST /api/events/{id}/book` | Authenticated (rate-limited) | `BookingController.book` | `BookingController.bookTickets` | `{ tickets }` (`>= 1`, integer) | `201`: `{ booking }`; `401 USER_NOT_FOUND`; `404 EVENT_NOT_FOUND`; `409 INSUFFICIENT_SEATS` / `EVENT_STARTED` |
| `GET /api/bookings/me` | Authenticated | `BookingController.listMine` | `BookingController.getMyBookings` | `?page=1&limit=10` | `200`: `{ data: BookingDto[], pagination }` |
| `POST /api/bookings/{id}/cancel` | Owner (rate-limited) | `BookingController.cancel` | `BookingController.cancelBooking` | Path UUID `id` | `200`: `{ booking }`; `403 NOT_BOOKING_OWNER`; `404 BOOKING_NOT_FOUND`; `409 ALREADY_CANCELLED` / `EVENT_STARTED` |
| `GET /api/admin/dashboard/stats` | `ADMIN` | `AdminController.getDashboardStats` | `AdminController.getDashboardStats` | None | `200`: `{ summary, charts, recent }` |
| `GET /api/admin/events` | `ADMIN` | `AdminController.listEvents` | `AdminController.listEvents` | `?page&limit&q&category&status=all\|upcoming\|past\|sold_out` | `200`: `{ data: AdminEventItemDto[], pagination }` |
| `GET /api/admin/users` | `ADMIN` | `AdminController.listUsers` | `AdminController.listUsers` | `?page&limit&q&role=USER\|ADMIN` | `200`: `{ data: AdminUserSummaryDto[], pagination }` |
| `GET /api/admin/users/{id}` | `ADMIN` | `AdminController.getUserById` | `AdminController.getUserById` | Path UUID `id` | `200`: `{ user: AdminUserDetailDto }`; `404 USER_NOT_FOUND` |
| `GET /api/admin/users/{id}/bookings` | `ADMIN` | `AdminController.getUserBookings` | `AdminController.getUserBookings` | `?page&limit` | `200`: `{ data: BookingDto[], pagination }`; `404 USER_NOT_FOUND` |
| `GET /api/admin/bookings` | `ADMIN` | `AdminController.listBookings` | `AdminController.listBookings` | `?page&limit&q&status&eventId&from&to` | `200`: `{ data: AdminBookingItemDto[], pagination }` |
| `GET /api/admin/bookings/{id}` | `ADMIN` | `AdminController.getBookingById` | `AdminController.getBookingById` | Path UUID `id` | `200`: `{ booking: AdminBookingDetailDto }`; `404 BOOKING_NOT_FOUND` |
| `GET /api/admin/activity-logs` | `ADMIN` | `AdminController.listActivityLogs` | `AdminController.listActivityLogs` | `?page&limit&action&entityType&actorId&from&to` | `200`: `{ data: AuditLogDto[], pagination }` |

---

## Contract Compatibility Note (Prompt Spec vs Existing Frontend)

- Existing frontend types (`BookingItem` in `frontend/src/types/api.ts`) expect `tickets`, `unitPrice`, `totalPrice`, `bookingDateTime`, `status`, and nested `{ event }` (plus `{ user }` in admin endpoints).
- Adding `bookingReference` is safe only as an additive optional field (or via a Flyway migration if desired), whereas renaming `tickets` → `ticketQuantity` or `unitPrice` → `unitPriceSnapshot` would break the existing React UI unless the frontend is modified alongside it. Recommendation: **preserve existing field names** in Spring Boot DTOs.
