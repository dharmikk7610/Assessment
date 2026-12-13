-- Normalize legacy Prisma PostgreSQL ENUM columns when migrating an existing database cleanly to JPA VARCHAR + CHECK constraints.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'users' AND column_name = 'role' AND data_type = 'USER-DEFINED'
    ) THEN
        ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
        ALTER TABLE users ALTER COLUMN role TYPE VARCHAR(20) USING role::text;
        ALTER TABLE users ALTER COLUMN role SET DEFAULT 'USER';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check'
    ) THEN
        ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('USER', 'ADMIN'));
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'bookings' AND column_name = 'status' AND data_type = 'USER-DEFINED'
    ) THEN
        ALTER TABLE bookings ALTER COLUMN status DROP DEFAULT;
        ALTER TABLE bookings ALTER COLUMN status TYPE VARCHAR(20) USING status::text;
        ALTER TABLE bookings ALTER COLUMN status SET DEFAULT 'CONFIRMED';
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'bookings_status_check'
    ) THEN
        ALTER TABLE bookings ADD CONSTRAINT bookings_status_check CHECK (status IN ('CONFIRMED', 'CANCELLED'));
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'audit_logs' AND column_name = 'action' AND data_type = 'USER-DEFINED'
    ) THEN
        ALTER TABLE audit_logs ALTER COLUMN action TYPE VARCHAR(40) USING action::text;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'audit_logs_action_check'
    ) THEN
        ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_action_check CHECK (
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
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'audit_logs' AND column_name = 'entity_type' AND data_type = 'USER-DEFINED'
    ) THEN
        ALTER TABLE audit_logs ALTER COLUMN entity_type TYPE VARCHAR(20) USING entity_type::text;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'audit_logs_entity_type_check'
    ) THEN
        ALTER TABLE audit_logs ADD CONSTRAINT audit_logs_entity_type_check CHECK (
            entity_type IN ('AUTH', 'USER', 'EVENT', 'BOOKING')
        );
    END IF;

    DROP TYPE IF EXISTS "Role";
    DROP TYPE IF EXISTS "BookingStatus";
    DROP TYPE IF EXISTS "AuditAction";
    DROP TYPE IF EXISTS "AuditEntityType";
END $$;
