package com.eventbooking.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.eventbooking.TestcontainersConfiguration;
import com.eventbooking.entity.AuditAction;
import com.eventbooking.entity.AuditEntityType;
import com.eventbooking.entity.AuditLog;
import com.eventbooking.entity.Booking;
import com.eventbooking.entity.BookingStatus;
import com.eventbooking.entity.Event;
import com.eventbooking.entity.Role;
import com.eventbooking.entity.User;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@DataJpaTest
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Import(TestcontainersConfiguration.class)
@ActiveProfiles("test")
@Transactional(propagation = Propagation.NOT_SUPPORTED)
class PersistenceAndConstraintsTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EventRepository eventRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    void cleanDatabase() {
        jdbcTemplate.execute("TRUNCATE TABLE audit_logs, bookings, events, users CASCADE");
    }

    private User persistUser(String email, Role role) {
        User user = new User("Test User", email, "$2a$10$hashhashhashhashhashhashhashhashhashhashhash", role);
        return userRepository.saveAndFlush(user);
    }

    private Event persistEvent(String code, int totalSeats, int availableSeats) {
        Event event = new Event(
                code,
                "Symphony Night",
                "Grand Hall",
                "Music",
                "Live orchestral performance",
                Instant.parse("2030-06-15T19:00:00Z"),
                new BigDecimal("149.50"),
                totalSeats,
                availableSeats);
        return eventRepository.saveAndFlush(event);
    }

    @Test
    void persistsEntitiesAndEnforcesUniqueConstraints() {
        User user = persistUser("asha@example.com", Role.USER);
        Event event = persistEvent("SYMP-01", 100, 100);

        Booking booking = new Booking(
                user,
                event,
                2,
                new BigDecimal("149.50"),
                new BigDecimal("299.00"),
                Instant.parse("2030-01-10T10:00:00Z"),
                BookingStatus.CONFIRMED);
        Booking savedBooking = bookingRepository.saveAndFlush(booking);

        assertThat(savedBooking.getId()).isNotNull();
        assertThat(savedBooking.getUnitPrice()).isEqualByComparingTo("149.50");
        assertThat(savedBooking.getTotalPrice()).isEqualByComparingTo("299.00");

        AuditLog log = new AuditLog(
                user,
                user.getEmail(),
                AuditAction.BOOKING_CREATED,
                AuditEntityType.BOOKING,
                savedBooking.getId().toString(),
                Map.of("tickets", 2, "totalPrice", "299.00"),
                "127.0.0.1");
        AuditLog savedLog = auditLogRepository.saveAndFlush(log);
        assertThat(savedLog.getMetadata()).containsEntry("tickets", 2);

        User duplicateEmail = new User("Other", "asha@example.com", "hash", Role.USER);
        assertThatThrownBy(() -> userRepository.saveAndFlush(duplicateEmail))
                .isInstanceOf(DataIntegrityViolationException.class);

        Event duplicateCode = new Event(
                "SYMP-01",
                "Other",
                "Hall",
                "Music",
                "Desc",
                Instant.parse("2030-07-01T19:00:00Z"),
                new BigDecimal("50.00"),
                20,
                20);
        assertThatThrownBy(() -> eventRepository.saveAndFlush(duplicateCode))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void enforcesDatabaseCheckConstraintsIndependentlyOfJavaValidation() {
        UUID badEventId = UUID.randomUUID();
        assertThatThrownBy(() -> jdbcTemplate.update(
                        """
                        INSERT INTO events (id, event_code, name, venue, category, description,
                                            event_date_time, ticket_price, total_seats, available_seats)
                        VALUES (?, 'BAD-SEAT', 'Bad', 'Venue', 'Music', 'Desc',
                                TIMESTAMPTZ '2030-06-01T18:00:00Z', 50.00, 10, 15)
                        """,
                        badEventId))
                .isInstanceOf(DataIntegrityViolationException.class);

        assertThatThrownBy(() -> jdbcTemplate.update(
                        """
                        INSERT INTO events (id, event_code, name, venue, category, description,
                                            event_date_time, ticket_price, total_seats, available_seats)
                        VALUES (?, 'NEG-PRICE', 'Bad', 'Venue', 'Music', 'Desc',
                                TIMESTAMPTZ '2030-06-01T18:00:00Z', -1.00, 10, 10)
                        """,
                        UUID.randomUUID()))
                .isInstanceOf(DataIntegrityViolationException.class);

        User user = persistUser("buyer@example.com", Role.USER);
        Event event = persistEvent("GOOD-01", 20, 20);

        assertThatThrownBy(() -> jdbcTemplate.update(
                        """
                        INSERT INTO bookings (id, user_id, event_id, tickets, unit_price, total_price, status)
                        VALUES (?, ?, ?, 0, 10.00, 0.00, 'CONFIRMED')
                        """,
                        UUID.randomUUID(),
                        user.getId(),
                        event.getId()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void restrictsDeletingUserOrEventWithBookingsWhileNullingAuditActor() {
        User user = persistUser("restrict@example.com", Role.USER);
        Event event = persistEvent("REST-01", 30, 28);
        bookingRepository.saveAndFlush(new Booking(
                user,
                event,
                2,
                new BigDecimal("100.00"),
                new BigDecimal("200.00"),
                Instant.now(),
                BookingStatus.CONFIRMED));

        assertThatThrownBy(() -> jdbcTemplate.update("DELETE FROM users WHERE id = ?", user.getId()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbcTemplate.update("DELETE FROM events WHERE id = ?", event.getId()))
                .isInstanceOf(DataIntegrityViolationException.class);

        User removableUser = persistUser("audit-only@example.com", Role.USER);
        AuditLog log = auditLogRepository.saveAndFlush(new AuditLog(
                removableUser,
                removableUser.getEmail(),
                AuditAction.LOGIN_SUCCESS,
                AuditEntityType.AUTH,
                removableUser.getId().toString(),
                null,
                "127.0.0.1"));

        jdbcTemplate.update("DELETE FROM users WHERE id = ?", removableUser.getId());

        AuditLog reloaded = auditLogRepository.findById(log.getId()).orElseThrow();
        assertThat(reloaded.getActor()).isNull();
        assertThat(reloaded.getActorEmail()).isEqualTo("audit-only@example.com");
    }
}
