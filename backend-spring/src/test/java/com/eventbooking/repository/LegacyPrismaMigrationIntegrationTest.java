package com.eventbooking.repository;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@Testcontainers
class LegacyPrismaMigrationIntegrationTest {

    @Container
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Test
    void upgradesLegacyPrismaEnumColumnsToVarcharPreservingExistingRows() throws Exception {
        try (Connection conn =
                        DriverManager.getConnection(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
                Statement stmt = conn.createStatement()) {
            stmt.execute("""
                    CREATE TYPE "Role" AS ENUM ('USER', 'ADMIN');
                    CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'CANCELLED');
                    CREATE TYPE "AuditAction" AS ENUM ('LOGIN_SUCCESS', 'LOGIN_FAILED', 'USER_REGISTERED',
                        'EVENT_CREATED', 'EVENT_UPDATED', 'EVENT_DELETED', 'SEATS_ADDED', 'BOOKING_CREATED', 'BOOKING_CANCELLED');
                    CREATE TYPE "AuditEntityType" AS ENUM ('AUTH', 'USER', 'EVENT', 'BOOKING');
                    CREATE TABLE users (
                        id UUID PRIMARY KEY, name VARCHAR(100) NOT NULL, email VARCHAR(255) NOT NULL UNIQUE,
                        password VARCHAR(255) NOT NULL, role "Role" NOT NULL DEFAULT 'USER',
                        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    CREATE TABLE events (
                        id UUID PRIMARY KEY, event_code VARCHAR(30) NOT NULL UNIQUE, name VARCHAR(150) NOT NULL,
                        venue VARCHAR(150) NOT NULL, category VARCHAR(50) NOT NULL, description TEXT NOT NULL,
                        event_date_time TIMESTAMPTZ(3) NOT NULL, ticket_price NUMERIC(10,2) NOT NULL,
                        total_seats INT NOT NULL, available_seats INT NOT NULL,
                        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    CREATE TABLE bookings (
                        id UUID PRIMARY KEY, user_id UUID NOT NULL REFERENCES users(id),
                        event_id UUID NOT NULL REFERENCES events(id), tickets INT NOT NULL,
                        unit_price NUMERIC(10,2) NOT NULL, total_price NUMERIC(12,2) NOT NULL,
                        booking_date_time TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        status "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
                        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    CREATE TABLE audit_logs (
                        id UUID PRIMARY KEY, actor_id UUID REFERENCES users(id), actor_email VARCHAR(255),
                        action "AuditAction" NOT NULL, entity_type "AuditEntityType" NOT NULL,
                        entity_id VARCHAR(64), metadata JSONB, ip_address VARCHAR(45),
                        created_at TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
                    );
                    INSERT INTO users (id, name, email, password, role)
                    VALUES ('11111111-1111-1111-1111-111111111111', 'Admin', 'admin@neon.test', '$2a$10$hash', 'ADMIN');
                    """);
        }

        Flyway.configure()
                .dataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword())
                .locations("classpath:db/migration")
                .baselineOnMigrate(true)
                .baselineVersion("2")
                .load()
                .migrate();

        try (Connection conn =
                        DriverManager.getConnection(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
                Statement stmt = conn.createStatement()) {
            ResultSet colRs = stmt.executeQuery(
                    "SELECT data_type FROM information_schema.columns WHERE table_name='users' AND column_name='role'");
            assertThat(colRs.next()).isTrue();
            assertThat(colRs.getString("data_type")).isEqualTo("character varying");

            ResultSet userRs = stmt.executeQuery("SELECT email, role FROM users");
            assertThat(userRs.next()).isTrue();
            assertThat(userRs.getString("email")).isEqualTo("admin@neon.test");
            assertThat(userRs.getString("role")).isEqualTo("ADMIN");
        }
    }
}
