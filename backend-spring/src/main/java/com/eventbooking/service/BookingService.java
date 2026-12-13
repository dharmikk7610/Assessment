package com.eventbooking.service;

import com.eventbooking.dto.request.BookTicketsRequest;
import com.eventbooking.dto.response.BookingDto;
import com.eventbooking.dto.response.PaginatedResponse;
import com.eventbooking.dto.response.PaginationMeta;
import com.eventbooking.entity.AuditAction;
import com.eventbooking.entity.AuditEntityType;
import com.eventbooking.entity.Booking;
import com.eventbooking.entity.BookingStatus;
import com.eventbooking.entity.Event;
import com.eventbooking.entity.User;
import com.eventbooking.exception.ConflictException;
import com.eventbooking.exception.ForbiddenException;
import com.eventbooking.exception.InsufficientSeatsException;
import com.eventbooking.exception.ResourceNotFoundException;
import com.eventbooking.exception.UnauthorizedException;
import com.eventbooking.mapper.BookingMapper;
import com.eventbooking.repository.BookingRepository;
import com.eventbooking.repository.EventRepository;
import com.eventbooking.repository.UserRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BookingService {

    private final BookingRepository bookingRepository;
    private final EventRepository eventRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;
    private final Clock clock;

    public BookingService(
            BookingRepository bookingRepository,
            EventRepository eventRepository,
            UserRepository userRepository,
            AuditLogService auditLogService,
            Clock clock) {
        this.bookingRepository = bookingRepository;
        this.eventRepository = eventRepository;
        this.userRepository = userRepository;
        this.auditLogService = auditLogService;
        this.clock = clock;
    }

    @Transactional
    public BookingDto book(UUID userId, UUID eventId, BookTicketsRequest request, String ipAddress) {
        User user = userRepository
                .findById(userId)
                .orElseThrow(() -> new UnauthorizedException("User account no longer exists", "USER_NOT_FOUND"));

        Event event = eventRepository
                .findWithLockById(eventId)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found", "EVENT_NOT_FOUND"));

        Instant now = clock.instant();
        if (!event.getEventDateTime().isAfter(now)) {
            throw new ConflictException(
                    "Cannot book tickets for an event that has already started", "EVENT_STARTED");
        }

        int requestedTickets = request.getTickets();
        if (event.getAvailableSeats() < requestedTickets) {
            throw new InsufficientSeatsException(event.getAvailableSeats());
        }

        BigDecimal unitPrice = event.getTicketPrice().setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalPrice = unitPrice.multiply(BigDecimal.valueOf(requestedTickets)).setScale(2, RoundingMode.HALF_UP);

        event.reserveSeats(requestedTickets);
        eventRepository.save(event);

        Booking booking = new Booking(
                user, event, requestedTickets, unitPrice, totalPrice, now, BookingStatus.CONFIRMED);

        Booking saved;
        try {
            saved = bookingRepository.saveAndFlush(booking);
        } catch (DataIntegrityViolationException ex) {
            if (!userRepository.existsById(userId)) {
                throw new UnauthorizedException("User account no longer exists", "USER_NOT_FOUND");
            }
            throw ex;
        }

        auditLogService.record(
                user,
                user.getEmail(),
                AuditAction.BOOKING_CREATED,
                AuditEntityType.BOOKING,
                saved.getId() != null ? saved.getId().toString() : null,
                Map.of(
                        "eventId", event.getId().toString(),
                        "eventCode", event.getEventCode(),
                        "tickets", requestedTickets,
                        "totalPrice", totalPrice.toPlainString()),
                ipAddress);

        return BookingMapper.toDto(saved);
    }

    @Transactional(readOnly = true)
    public PaginatedResponse<BookingDto> listForUser(UUID userId, int page, int limit) {
        Page<Booking> result = bookingRepository.findByUserIdOrderByBookingDateTimeDescIdDesc(
                userId, PageRequest.of(page - 1, limit));
        List<BookingDto> items = result.getContent().stream().map(BookingMapper::toDto).toList();
        return new PaginatedResponse<>(items, PaginationMeta.from(result));
    }

    @Transactional
    public BookingDto cancel(UUID userId, UUID bookingId, String ipAddress) {
        Booking booking = bookingRepository
                .findWithLockById(bookingId)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found", "BOOKING_NOT_FOUND"));

        if (!booking.getUser().getId().equals(userId)) {
            throw new ForbiddenException("You can only cancel your own bookings", "NOT_BOOKING_OWNER");
        }

        if (booking.getStatus() == BookingStatus.CANCELLED) {
            throw new ConflictException("Booking is already cancelled", "ALREADY_CANCELLED");
        }

        Instant now = clock.instant();
        if (!booking.getEvent().getEventDateTime().isAfter(now)) {
            throw new ConflictException(
                    "Cannot cancel a booking after the event has started", "EVENT_STARTED");
        }

        Event lockedEvent = eventRepository
                .findWithLockById(booking.getEvent().getId())
                .orElseThrow(() -> new ResourceNotFoundException("Event not found", "EVENT_NOT_FOUND"));

        if (!lockedEvent.getEventDateTime().isAfter(now)) {
            throw new ConflictException(
                    "Cannot cancel a booking after the event has started", "EVENT_STARTED");
        }

        booking.cancel();
        lockedEvent.releaseSeats(booking.getTickets());
        eventRepository.save(lockedEvent);
        Booking saved = bookingRepository.save(booking);

        User owner = saved.getUser();
        auditLogService.record(
                owner,
                owner.getEmail(),
                AuditAction.BOOKING_CANCELLED,
                AuditEntityType.BOOKING,
                saved.getId() != null ? saved.getId().toString() : null,
                Map.of(
                        "eventId", lockedEvent.getId().toString(),
                        "eventCode", lockedEvent.getEventCode(),
                        "ticketsRestored", saved.getTickets()),
                ipAddress);

        return BookingMapper.toDto(saved);
    }
}
