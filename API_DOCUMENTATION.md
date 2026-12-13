# API Documentation (Spring Boot 3 Backend)

- **OpenAPI / Swagger UI (local/non-disabled):** `GET /swagger-ui.html` and `GET /v3/api-docs`
- **Monetary Values:** Formatted as 2-decimal strings (`"150.00"`).
- **Timestamps:** ISO-8601 UTC (`2030-08-01T10:00:00Z`).
- **Paginated Response Envelope:** `{ "data": [...], "pagination": { "page": 1, "limit": 10, "total": 0, "totalPages": 0 } }`
- **Standard Error Envelope:** `{ "error": { "code": "<ERROR_CODE>", "message": "<message>", "details": [{ "field": "...", "message": "..." }] } }`

---

## Health & Authentication

| Method & Path | Auth | Request | Responses |
|---|---|---|---|
| `GET /health` | Public | — | `200` `{ "status": "ok", "database": "up" }`; `503` `{ "status": "degraded", "database": "down" }` |
| `POST /api/auth/register` | Public (rate-limited) | `{ name, email, password }` (`Role.USER` forced) | `201` `{ user }`; `400 VALIDATION_ERROR`; `409 EMAIL_TAKEN`; `429 RATE_LIMIT_EXCEEDED` |
| `POST /api/auth/login` | Public (rate-limited) | `{ email, password }` | `200` `{ token, user }`; `401 INVALID_CREDENTIALS`; `429 RATE_LIMIT_EXCEEDED` |

---

## Events

| Method & Path | Auth | Request / Query | Responses |
|---|---|---|---|
| `GET /api/events` | Public | `?page=1&limit=10&includePast=false` | `200` `{ data: EventDto[], pagination }` |
| `GET /api/events/search` | Public | `?name&venue&category&from&to&minPrice&maxPrice&includePast&page&limit` | `200` `{ data: EventDto[], pagination }`; `400 VALIDATION_ERROR` |
| `GET /api/events/{id}` | Public | Path UUID `id` | `200` `{ event }`; `404 EVENT_NOT_FOUND` |
| `POST /api/events` | `ADMIN` | `{ eventCode, name, venue, category, description, eventDateTime, ticketPrice, totalSeats }` | `201` `{ event }`; `400 VALIDATION_ERROR`; `409 DUPLICATE_EVENT_CODE` |
| `PUT /api/events/{id}` | `ADMIN` | Partial update fields excluding `totalSeats` / `availableSeats` | `200` `{ event }`; `400 VALIDATION_ERROR`; `404 EVENT_NOT_FOUND`; `409 EVENT_STARTED` / `DUPLICATE_EVENT_CODE` |
| `POST /api/events/{id}/add-seats` | `ADMIN` | `{ seats }` (`>= 1`, total cap `1,000,000`) | `200` `{ event }`; `404 EVENT_NOT_FOUND`; `409 EVENT_STARTED` / `SEAT_LIMIT_EXCEEDED` |
| `DELETE /api/events/{id}` | `ADMIN` | Path UUID `id` | `204`; `404 EVENT_NOT_FOUND`; `409 EVENT_HAS_BOOKINGS` |

---

## Bookings

| Method & Path | Auth | Request / Query | Responses |
|---|---|---|---|
| `POST /api/events/{id}/book` | Authenticated (rate-limited) | `{ tickets }` (`>= 1`, integer) | `201` `{ booking }`; `401 USER_NOT_FOUND`; `404 EVENT_NOT_FOUND`; `409 INSUFFICIENT_SEATS` / `EVENT_STARTED`; `429` |
| `GET /api/bookings/me` | Authenticated | `?page=1&limit=10` | `200` `{ data: BookingDto[], pagination }` |
| `POST /api/bookings/{id}/cancel` | Owner (rate-limited) | Path UUID `id` | `200` `{ booking }`; `403 NOT_BOOKING_OWNER`; `404 BOOKING_NOT_FOUND`; `409 ALREADY_CANCELLED` / `EVENT_STARTED`; `429` |

---

## Admin APIs (`ADMIN` role required)

| Method & Path | Query / Param | Response |
|---|---|---|
| `GET /api/admin/dashboard/stats` | — | `200` `{ summary, charts: { bookingStatusDistribution, eventPopularity, bookingsOverTime }, recent: { users, bookings, activity } }` |
| `GET /api/admin/events` | `?page&limit&q&category&status=all\|upcoming\|past\|sold_out` | `200` `{ data: AdminEventListItemDto[], pagination }` |
| `GET /api/admin/users` | `?page&limit&q&role=USER\|ADMIN` | `200` `{ data: AdminUserSummaryDto[], pagination }` (never includes passwords) |
| `GET /api/admin/users/{id}` | Path UUID `id` | `200` `{ user: AdminUserDetailDto }`; `404 USER_NOT_FOUND` |
| `GET /api/admin/users/{id}/bookings` | `?page&limit` | `200` `{ data: BookingDto[], pagination }`; `404 USER_NOT_FOUND` |
| `GET /api/admin/bookings` | `?page&limit&q&status=CONFIRMED\|CANCELLED&eventId&from&to` | `200` `{ data: AdminBookingItemDto[], pagination }` |
| `GET /api/admin/bookings/{id}` | Path UUID `id` | `200` `{ booking: AdminBookingDetailDto }`; `404 BOOKING_NOT_FOUND` |
| `GET /api/admin/activity-logs` | `?page&limit&action&entityType&actorId&from&to` | `200` `{ data: AuditLogDto[], pagination }` |
