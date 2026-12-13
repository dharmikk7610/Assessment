# Database Design (PostgreSQL 16 + Flyway)

## 1. Migration Strategy

Database schema changes are versioned in `backend-spring/src/main/resources/db/migration/`:
- `V1__baseline.sql`: Baseline health sanity check.
- `V2__create_core_tables.sql`: Creates `users`, `events`, `bookings`, and `audit_logs`, unique constraints, foreign keys, `CHECK` constraints, and query indexes.

Hibernate runs with `spring.jpa.hibernate.ddl-auto: validate` in all profiles so entity mappings are checked strictly against Flyway migrations at startup.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
  users {
    uuid id PK
    varchar name "NOT NULL (100)"
    varchar email UK "NOT NULL (255)"
    varchar password "NOT NULL (BCrypt hash)"
    varchar role "USER | ADMIN"
    timestamptz created_at
    timestamptz updated_at
  }

  events {
    uuid id PK
    varchar event_code UK "NOT NULL (30)"
    varchar name "NOT NULL (150)"
    varchar venue "NOT NULL (150)"
    varchar category "NOT NULL (50)"
    text description "NOT NULL"
    timestamptz event_date_time "NOT NULL"
    numeric ticket_price "DECIMAL(10,2), >= 0"
    int total_seats "> 0"
    int available_seats "0..total_seats"
    timestamptz created_at
    timestamptz updated_at
  }

  bookings {
    uuid id PK
    uuid user_id FK "ON DELETE RESTRICT"
    uuid event_id FK "ON DELETE RESTRICT"
    int tickets ">= 1"
    numeric unit_price "DECIMAL(10,2), >= 0"
    numeric total_price "DECIMAL(12,2), >= 0"
    timestamptz booking_date_time "NOT NULL"
    varchar status "CONFIRMED | CANCELLED"
    timestamptz created_at
    timestamptz updated_at
  }

  audit_logs {
    uuid id PK
    uuid actor_id FK "nullable, ON DELETE SET NULL"
    varchar actor_email
    varchar action "NOT NULL"
    varchar entity_type "NOT NULL"
    varchar entity_id
    jsonb metadata
    varchar ip_address
    timestamptz created_at
  }

  users ||--o{ bookings : places
  events ||--o{ bookings : reserves
  users ||--o{ audit_logs : performs
```

---

## 3. Integrity Constraints & Indexes

### Check Constraints (`V2__create_core_tables.sql`)
- `chk_users_role`: `role IN ('USER', 'ADMIN')`
- `chk_events_ticket_price_nonneg`: `ticket_price >= 0`
- `chk_events_total_seats_pos`: `total_seats > 0`
- `chk_events_available_seats_range`: `available_seats >= 0 AND available_seats <= total_seats`
- `chk_bookings_tickets_pos`: `tickets >= 1`
- `chk_bookings_unit_price_nonneg`: `unit_price >= 0`
- `chk_bookings_total_price_nonneg`: `total_price >= 0`
- `chk_bookings_status`: `status IN ('CONFIRMED', 'CANCELLED')`
- `chk_audit_logs_action` & `chk_audit_logs_entity_type`: Valid audit enum values.

### Foreign Key Policies
- `bookings.user_id` & `bookings.event_id`: `ON DELETE RESTRICT` to protect historical financial booking records.
- `audit_logs.actor_id`: `ON DELETE SET NULL` so audit history survives user deletion while preserving `actor_email`.

### Indexes
- `idx_events_event_date_time`, `idx_events_category`, `idx_events_ticket_price`
- `idx_bookings_user_id_booking_date_time`, `idx_bookings_event_id`, `idx_bookings_status`, `idx_bookings_booking_date_time`
- `idx_audit_logs_created_at`, `idx_audit_logs_action`, `idx_audit_logs_entity_type`, `idx_audit_logs_actor_id`
