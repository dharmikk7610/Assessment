CREATE TABLE users (
    id UUID NOT NULL,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) NOT NULL DEFAULT 'USER',
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT users_pkey PRIMARY KEY (id),
    CONSTRAINT users_email_key UNIQUE (email),
    CONSTRAINT users_role_check CHECK (role IN ('USER', 'ADMIN'))
);

CREATE TABLE events (
    id UUID NOT NULL,
    event_code VARCHAR(30) NOT NULL,
    name VARCHAR(150) NOT NULL,
    venue VARCHAR(150) NOT NULL,
    category VARCHAR(50) NOT NULL,
    description TEXT NOT NULL,
    event_date_time TIMESTAMPTZ(3) NOT NULL,
    ticket_price NUMERIC(10, 2) NOT NULL,
    total_seats INTEGER NOT NULL,
    available_seats INTEGER NOT NULL,
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT events_pkey PRIMARY KEY (id),
    CONSTRAINT events_event_code_key UNIQUE (event_code),
    CONSTRAINT events_total_seats_positive CHECK (total_seats > 0),
    CONSTRAINT events_available_seats_non_negative CHECK (available_seats >= 0),
    CONSTRAINT events_available_seats_within_total CHECK (available_seats <= total_seats),
    CONSTRAINT events_ticket_price_non_negative CHECK (ticket_price >= 0)
);

CREATE INDEX events_event_date_time_idx ON events (event_date_time);
CREATE INDEX events_category_idx ON events (category);
CREATE INDEX events_venue_idx ON events (venue);

CREATE TABLE bookings (
    id UUID NOT NULL,
    user_id UUID NOT NULL,
    event_id UUID NOT NULL,
    tickets INTEGER NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL,
    total_price NUMERIC(12, 2) NOT NULL,
    booking_date_time TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(20) NOT NULL DEFAULT 'CONFIRMED',
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT bookings_pkey PRIMARY KEY (id),
    CONSTRAINT bookings_user_id_fkey FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT bookings_event_id_fkey FOREIGN KEY (event_id) REFERENCES events (id) ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT bookings_tickets_positive CHECK (tickets >= 1),
    CONSTRAINT bookings_unit_price_non_negative CHECK (unit_price >= 0),
    CONSTRAINT bookings_total_price_non_negative CHECK (total_price >= 0),
    CONSTRAINT bookings_status_check CHECK (status IN ('CONFIRMED', 'CANCELLED'))
);

CREATE INDEX bookings_user_id_created_at_idx ON bookings (user_id, created_at);
CREATE INDEX bookings_event_id_idx ON bookings (event_id);

CREATE TABLE audit_logs (
    id UUID NOT NULL,
    actor_id UUID,
    actor_email VARCHAR(255),
    action VARCHAR(40) NOT NULL,
    entity_type VARCHAR(20) NOT NULL,
    entity_id VARCHAR(64),
    metadata JSONB,
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT audit_logs_pkey PRIMARY KEY (id),
    CONSTRAINT audit_logs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT audit_logs_action_check CHECK (
        action IN (
            'LOGIN_SUCCESS',
            'LOGIN_FAILED',
            'USER_REGISTERED',
            'EVENT_CREATED',
            'EVENT_UPDATED',
            'EVENT_DELETED',
            'SEATS_ADDED',
            'BOOKING_CREATED',
            'BOOKING_CANCELLED'
        )
    ),
    CONSTRAINT audit_logs_entity_type_check CHECK (entity_type IN ('AUTH', 'USER', 'EVENT', 'BOOKING'))
);

CREATE INDEX audit_logs_created_at_idx ON audit_logs (created_at);
CREATE INDEX audit_logs_action_created_at_idx ON audit_logs (action, created_at);
CREATE INDEX audit_logs_actor_id_created_at_idx ON audit_logs (actor_id, created_at);
CREATE INDEX audit_logs_entity_type_entity_id_idx ON audit_logs (entity_type, entity_id);
