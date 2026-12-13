package com.eventbooking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.eventbooking.dto.request.BookTicketsRequest;
import com.eventbooking.dto.response.BookingDto;
import com.eventbooking.entity.AuditAction;
import com.eventbooking.entity.AuditEntityType;
import com.eventbooking.entity.Booking;
import com.eventbooking.entity.BookingStatus;
import com.eventbooking.entity.Event;
import com.eventbooking.entity.Role;
import com.eventbooking.entity.User;
import com.eventbooking.exception.ConflictException;
import com.eventbooking.exception.ForbiddenException;
import com.eventbooking.exception.InsufficientSeatsException;
import com.eventbooking.exception.ResourceNotFoundException;
import com.eventbooking.exception.UnauthorizedException;
import com.eventbooking.repository.BookingRepository;
import com.eventbooking.repository.EventRepository;
import com.eventbooking.repository.UserRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

@ExtendWith(MockitoExtension.class)
class BookingServiceTest {

    private static final Instant NOW = Instant.parse("2030-01-01T12:00:00Z");

    @Mock
    private BookingRepository bookingRepository;

    @Mock
    private EventRepository eventRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private AuditLogService auditLogService;

    private BookingService bookingService;

    @BeforeEach
    void setUp() {
        bookingService = new BookingService(
                bookingRepository,
                eventRepository,
                userRepository,
                auditLogService,
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void bookTicketsCalculatesBigDecimalSnapshotDecrementsSeatsAndLogsAudit() {
        UUID userId = UUID.randomUUID();
        UUID eventId = UUID.randomUUID();
        User user = new User("Asha", "asha@example.com", "hash", Role.USER);
        ReflectionTestUtils.setField(user, "id", userId);

        Event event = new Event(
                "SYMP-30",
                "Symposium",
                "Hall A",
                "Tech",
                "Talks",
                NOW.plusSeconds(86_400),
                new BigDecimal("149.99"),
                50,
                10);
        ReflectionTestUtils.setField(event, "id", eventId);

        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        when(eventRepository.findWithLockById(eventId)).thenReturn(Optional.of(event));
        when(eventRepository.save(any(Event.class))).thenAnswer(inv -> inv.getArgument(0));
        when(bookingRepository.saveAndFlush(any(Booking.class))).thenAnswer(inv -> {
            Booking saved = inv.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", UUID.randomUUID());
            return saved;
        });

        BookingDto dto = bookingService.book(userId, eventId, new BookTicketsRequest(3), "127.0.0.1");

        assertThat(dto.tickets()).isEqualTo(3);
        assertThat(dto.unitPrice()).isEqualTo("149.99");
        assertThat(dto.totalPrice()).isEqualTo("449.97");
        assertThat(dto.status()).isEqualTo(BookingStatus.CONFIRMED);
        assertThat(event.getAvailableSeats()).isEqualTo(7);
        verify(auditLogService).record(
                eq(user),
                eq("asha@example.com"),
                eq(AuditAction.BOOKING_CREATED),
                eq(AuditEntityType.BOOKING),
                any(),
                any(),
                eq("127.0.0.1"));
    }

    @Test
    void bookRejectsMissingUserPastEventAndInsufficientSeats() {
        UUID userId = UUID.randomUUID();
        UUID eventId = UUID.randomUUID();

        when(userRepository.findById(userId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> bookingService.book(userId, eventId, new BookTicketsRequest(1), "127.0.0.1"))
                .isInstanceOf(UnauthorizedException.class);

        User user = new User("Asha", "asha@example.com", "hash", Role.USER);
        ReflectionTestUtils.setField(user, "id", userId);
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));

        Event started = new Event(
                "OLD-1", "Old", "Hall", "Music", "Desc", NOW.minusSeconds(1), new BigDecimal("10.00"), 10, 5);
        ReflectionTestUtils.setField(started, "id", eventId);
        when(eventRepository.findWithLockById(eventId)).thenReturn(Optional.of(started));
        assertThatThrownBy(() -> bookingService.book(userId, eventId, new BookTicketsRequest(1), "127.0.0.1"))
                .isInstanceOf(ConflictException.class);

        Event limited = new Event(
                "NEW-1", "New", "Hall", "Music", "Desc", NOW.plusSeconds(3600), new BigDecimal("10.00"), 10, 2);
        ReflectionTestUtils.setField(limited, "id", eventId);
        when(eventRepository.findWithLockById(eventId)).thenReturn(Optional.of(limited));
        assertThatThrownBy(() -> bookingService.book(userId, eventId, new BookTicketsRequest(3), "127.0.0.1"))
                .isInstanceOf(InsufficientSeatsException.class);
        assertThat(limited.getAvailableSeats()).isEqualTo(2);
    }

    @Test
    void cancelEnforcesOwnershipSingleCancellationEventTimeAndRestoresSeats() {
        UUID ownerId = UUID.randomUUID();
        UUID otherId = UUID.randomUUID();
        UUID eventId = UUID.randomUUID();
        UUID bookingId = UUID.randomUUID();

        User owner = new User("Owner", "owner@example.com", "hash", Role.USER);
        ReflectionTestUtils.setField(owner, "id", ownerId);

        Event upcoming = new Event(
                "FEST-1", "Fest", "Park", "Music", "Live", NOW.plusSeconds(7200), new BigDecimal("25.00"), 20, 5);
        ReflectionTestUtils.setField(upcoming, "id", eventId);

        Booking booking = new Booking(
                owner, upcoming, 4, new BigDecimal("25.00"), new BigDecimal("100.00"), NOW, BookingStatus.CONFIRMED);
        ReflectionTestUtils.setField(booking, "id", bookingId);

        when(bookingRepository.findWithLockById(bookingId)).thenReturn(Optional.of(booking));
        assertThatThrownBy(() -> bookingService.cancel(otherId, bookingId, "127.0.0.1"))
                .isInstanceOf(ForbiddenException.class);

        when(eventRepository.findWithLockById(eventId)).thenReturn(Optional.of(upcoming));
        when(eventRepository.save(any(Event.class))).thenAnswer(inv -> inv.getArgument(0));
        when(bookingRepository.save(any(Booking.class))).thenAnswer(inv -> inv.getArgument(0));

        BookingDto cancelled = bookingService.cancel(ownerId, bookingId, "127.0.0.1");
        assertThat(cancelled.status()).isEqualTo(BookingStatus.CANCELLED);
        assertThat(upcoming.getAvailableSeats()).isEqualTo(9);

        assertThatThrownBy(() -> bookingService.cancel(ownerId, bookingId, "127.0.0.1"))
                .isInstanceOf(ConflictException.class);

        UUID missingId = UUID.randomUUID();
        when(bookingRepository.findWithLockById(missingId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> bookingService.cancel(ownerId, missingId, "127.0.0.1"))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
