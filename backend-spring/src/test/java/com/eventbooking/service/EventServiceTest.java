package com.eventbooking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.eventbooking.dto.request.AddSeatsRequest;
import com.eventbooking.dto.request.CreateEventRequest;
import com.eventbooking.dto.request.UpdateEventRequest;
import com.eventbooking.dto.response.EventDto;
import com.eventbooking.entity.AuditAction;
import com.eventbooking.entity.AuditEntityType;
import com.eventbooking.entity.Event;
import com.eventbooking.entity.Role;
import com.eventbooking.entity.User;
import com.eventbooking.exception.ConflictException;
import com.eventbooking.exception.ResourceNotFoundException;
import com.eventbooking.exception.ValidationException;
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
class EventServiceTest {

    private static final Instant NOW = Instant.parse("2030-01-01T12:00:00Z");

    @Mock
    private EventRepository eventRepository;

    @Mock
    private BookingRepository bookingRepository;

    @Mock
    private UserRepository userRepository;

    @Mock
    private AuditLogService auditLogService;

    private EventService eventService;

    @BeforeEach
    void setUp() {
        eventService = new EventService(
                eventRepository,
                bookingRepository,
                userRepository,
                auditLogService,
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void createEventSetsAvailableSeatsEqualToTotalAndLogsAudit() {
        UUID adminId = UUID.randomUUID();
        User admin = new User("Admin", "admin@example.com", "hash", Role.ADMIN);
        ReflectionTestUtils.setField(admin, "id", adminId);

        CreateEventRequest req = new CreateEventRequest(
                "symp-2030",
                "  Tech Symposium ",
                " Main Hall ",
                "Conference",
                "Annual showcase",
                NOW.plusSeconds(86_400),
                new BigDecimal("149.50"),
                200);

        when(eventRepository.findByEventCode("SYMP-2030")).thenReturn(Optional.empty());
        when(userRepository.findById(adminId)).thenReturn(Optional.of(admin));
        when(eventRepository.save(any(Event.class))).thenAnswer(inv -> {
            Event saved = inv.getArgument(0);
            ReflectionTestUtils.setField(saved, "id", UUID.randomUUID());
            return saved;
        });

        EventDto dto = eventService.create(req, adminId, "127.0.0.1");

        assertThat(dto.eventCode()).isEqualTo("SYMP-2030");
        assertThat(dto.totalSeats()).isEqualTo(200);
        assertThat(dto.availableSeats()).isEqualTo(200);
        assertThat(dto.ticketPrice()).isEqualTo("149.50");
        verify(auditLogService).record(
                eq(admin),
                eq("admin@example.com"),
                eq(AuditAction.EVENT_CREATED),
                eq(AuditEntityType.EVENT),
                any(),
                any(),
                eq("127.0.0.1"));
    }

    @Test
    void createEventRejectsPastTimestampAndDuplicateEventCode() {
        UUID adminId = UUID.randomUUID();
        CreateEventRequest pastReq = new CreateEventRequest(
                "PAST-1",
                "Past Event",
                "Hall",
                "Music",
                "Desc",
                NOW.minusSeconds(60),
                new BigDecimal("10.00"),
                10);

        assertThatThrownBy(() -> eventService.create(pastReq, adminId, "127.0.0.1"))
                .isInstanceOf(ValidationException.class);

        CreateEventRequest dupReq = new CreateEventRequest(
                "SYMP-2030",
                "Symp",
                "Hall",
                "Tech",
                "Desc",
                NOW.plusSeconds(3600),
                new BigDecimal("10.00"),
                10);
        Event existing = new Event(
                "SYMP-2030",
                "Existing",
                "Hall",
                "Tech",
                "Desc",
                NOW.plusSeconds(7200),
                new BigDecimal("10.00"),
                10,
                10);
        when(eventRepository.findByEventCode("SYMP-2030")).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> eventService.create(dupReq, adminId, "127.0.0.1"))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void updateRejectsStartedEventsAndDeleteRejectsEventsWithBookings() {
        UUID adminId = UUID.randomUUID();
        UUID eventId = UUID.randomUUID();
        Event started = new Event(
                "OLD-1",
                "Started",
                "Hall",
                "Tech",
                "Desc",
                NOW.minusSeconds(10),
                new BigDecimal("25.00"),
                50,
                10);
        ReflectionTestUtils.setField(started, "id", eventId);

        when(eventRepository.findById(eventId)).thenReturn(Optional.of(started));
        UpdateEventRequest updateReq = new UpdateEventRequest(
                null, "New Name", null, null, null, null, null);

        assertThatThrownBy(() -> eventService.update(eventId, updateReq, adminId, "127.0.0.1"))
                .isInstanceOf(ConflictException.class);

        when(bookingRepository.countByEventId(eventId)).thenReturn(3L);
        assertThatThrownBy(() -> eventService.delete(eventId, adminId, "127.0.0.1"))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void addSeatsEnforcesUpcomingEventMaxSeatCapAndIncrementsBothCounts() {
        UUID adminId = UUID.randomUUID();
        UUID eventId = UUID.randomUUID();
        Event upcoming = new Event(
                "CONF-1",
                "Conf",
                "Arena",
                "Tech",
                "Desc",
                NOW.plusSeconds(7200),
                new BigDecimal("50.00"),
                999_990,
                500);
        ReflectionTestUtils.setField(upcoming, "id", eventId);

        when(eventRepository.findWithLockById(eventId)).thenReturn(Optional.of(upcoming));
        when(eventRepository.save(any(Event.class))).thenAnswer(inv -> inv.getArgument(0));
        assertThatThrownBy(() -> eventService.addSeats(eventId, new AddSeatsRequest(15), adminId, "127.0.0.1"))
                .isInstanceOf(ConflictException.class);

        EventDto updated = eventService.addSeats(eventId, new AddSeatsRequest(10), adminId, "127.0.0.1");
        assertThat(updated.totalSeats()).isEqualTo(1_000_000);
        assertThat(updated.availableSeats()).isEqualTo(510);
        verify(eventRepository).save(upcoming);
        verify(auditLogService).record(
                any(),
                any(),
                eq(AuditAction.SEATS_ADDED),
                eq(AuditEntityType.EVENT),
                eq(eventId.toString()),
                any(),
                eq("127.0.0.1"));

        UUID missingId = UUID.randomUUID();
        when(eventRepository.findWithLockById(missingId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> eventService.addSeats(missingId, new AddSeatsRequest(5), adminId, "127.0.0.1"))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
