package com.eventbooking.service;

import com.eventbooking.dto.request.AddSeatsRequest;
import com.eventbooking.dto.request.CreateEventRequest;
import com.eventbooking.dto.request.EventSearchQuery;
import com.eventbooking.dto.request.UpdateEventRequest;
import com.eventbooking.dto.response.EventDto;
import com.eventbooking.dto.response.PaginatedResponse;
import com.eventbooking.dto.response.PaginationMeta;
import com.eventbooking.entity.AuditAction;
import com.eventbooking.entity.AuditEntityType;
import com.eventbooking.entity.Event;
import com.eventbooking.entity.User;
import com.eventbooking.exception.ConflictException;
import com.eventbooking.exception.ResourceNotFoundException;
import com.eventbooking.exception.ValidationException;
import com.eventbooking.mapper.EventMapper;
import com.eventbooking.repository.BookingRepository;
import com.eventbooking.repository.EventRepository;
import com.eventbooking.repository.EventSpecification;
import com.eventbooking.repository.UserRepository;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EventService {

    private final EventRepository eventRepository;
    private final BookingRepository bookingRepository;
    private final UserRepository userRepository;
    private final AuditLogService auditLogService;
    private final Clock clock;

    public EventService(
            EventRepository eventRepository,
            BookingRepository bookingRepository,
            UserRepository userRepository,
            AuditLogService auditLogService,
            Clock clock) {
        this.eventRepository = eventRepository;
        this.bookingRepository = bookingRepository;
        this.userRepository = userRepository;
        this.auditLogService = auditLogService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PaginatedResponse<EventDto> search(EventSearchQuery query) {
        PageRequest pageable = PageRequest.of(
                query.getPage() - 1,
                query.getLimit(),
                Sort.by(Sort.Order.asc("eventDateTime"), Sort.Order.asc("id")));
        Page<Event> page = eventRepository.findAll(
                EventSpecification.fromQuery(query, clock.instant()), pageable);
        List<EventDto> items = page.getContent().stream().map(EventMapper::toDto).toList();
        return new PaginatedResponse<>(items, PaginationMeta.from(page));
    }

    @Transactional(readOnly = true)
    public EventDto getById(UUID id) {
        Event event = eventRepository
                .findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found", "EVENT_NOT_FOUND"));
        return EventMapper.toDto(event);
    }

    @Transactional
    public EventDto create(CreateEventRequest request, UUID actorId, String ipAddress) {
        Instant now = clock.instant();
        if (!request.getEventDateTime().isAfter(now)) {
            throw new ValidationException("eventDateTime", "Event date must be in the future");
        }

        if (eventRepository.findByEventCode(request.getEventCode()).isPresent()) {
            throw new ConflictException(
                    "An event with this code already exists", "DUPLICATE_EVENT_CODE");
        }

        Event entity = new Event(
                request.getEventCode(),
                request.getName(),
                request.getVenue(),
                request.getCategory(),
                request.getDescription(),
                request.getEventDateTime(),
                request.getTicketPrice(),
                request.getTotalSeats(),
                request.getTotalSeats());

        Event saved;
        try {
            saved = eventRepository.save(entity);
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException(
                    "An event with this code already exists", "DUPLICATE_EVENT_CODE");
        }

        recordAudit(
                actorId,
                AuditAction.EVENT_CREATED,
                saved.getId(),
                Map.of(
                        "eventCode", saved.getEventCode(),
                        "totalSeats", saved.getTotalSeats()),
                ipAddress);

        return EventMapper.toDto(saved);
    }

    @Transactional
    public EventDto update(UUID id, UpdateEventRequest request, UUID actorId, String ipAddress) {
        Event event = eventRepository
                .findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found", "EVENT_NOT_FOUND"));

        Instant now = clock.instant();
        if (!event.getEventDateTime().isAfter(now)) {
            throw new ConflictException(
                    "Cannot modify an event that has already started", "EVENT_STARTED");
        }

        if (request.getEventDateTime() != null && !request.getEventDateTime().isAfter(now)) {
            throw new ValidationException("eventDateTime", "Event date must be in the future");
        }

        if (request.getEventCode() != null && !request.getEventCode().equals(event.getEventCode())) {
            if (eventRepository.existsByEventCode(request.getEventCode())) {
                throw new ConflictException(
                        "An event with this code already exists", "DUPLICATE_EVENT_CODE");
            }
            event.setEventCode(request.getEventCode());
        }
        if (request.getName() != null) {
            event.setName(request.getName());
        }
        if (request.getVenue() != null) {
            event.setVenue(request.getVenue());
        }
        if (request.getCategory() != null) {
            event.setCategory(request.getCategory());
        }
        if (request.getDescription() != null) {
            event.setDescription(request.getDescription());
        }
        if (request.getEventDateTime() != null) {
            event.setEventDateTime(request.getEventDateTime());
        }
        if (request.getTicketPrice() != null) {
            event.setTicketPrice(request.getTicketPrice());
        }

        Event saved;
        try {
            saved = eventRepository.save(event);
            eventRepository.flush();
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException(
                    "An event with this code already exists", "DUPLICATE_EVENT_CODE");
        }

        recordAudit(
                actorId,
                AuditAction.EVENT_UPDATED,
                saved.getId(),
                Map.of("eventCode", saved.getEventCode()),
                ipAddress);

        return EventMapper.toDto(saved);
    }

    @Transactional
    public EventDto addSeats(UUID id, AddSeatsRequest request, UUID actorId, String ipAddress) {
        Event event = eventRepository
                .findWithLockById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found", "EVENT_NOT_FOUND"));

        if (!event.getEventDateTime().isAfter(clock.instant())) {
            throw new ConflictException(
                    "Cannot add seats to an event that has already started", "EVENT_STARTED");
        }

        long updatedTotal = (long) event.getTotalSeats() + request.getSeats();
        if (updatedTotal > CreateEventRequest.MAX_SEATS) {
            throw new ConflictException(
                    "Adding seats would exceed maximum seat capacity of " + CreateEventRequest.MAX_SEATS,
                    "SEAT_LIMIT_EXCEEDED");
        }

        event.addSeats(request.getSeats());
        Event saved = eventRepository.save(event);

        recordAudit(
                actorId,
                AuditAction.SEATS_ADDED,
                saved.getId(),
                Map.of(
                        "addedSeats", request.getSeats(),
                        "totalSeats", saved.getTotalSeats(),
                        "availableSeats", saved.getAvailableSeats()),
                ipAddress);

        return EventMapper.toDto(saved);
    }

    @Transactional
    public void delete(UUID id, UUID actorId, String ipAddress) {
        Event event = eventRepository
                .findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Event not found", "EVENT_NOT_FOUND"));

        if (bookingRepository.countByEventId(id) > 0) {
            throw new ConflictException(
                    "Cannot delete an event with existing bookings", "EVENT_HAS_BOOKINGS");
        }

        try {
            eventRepository.delete(event);
            eventRepository.flush();
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException(
                    "Cannot delete an event with existing bookings", "EVENT_HAS_BOOKINGS");
        }

        recordAudit(
                actorId,
                AuditAction.EVENT_DELETED,
                id,
                Map.of(
                        "eventCode", event.getEventCode(),
                        "name", event.getName()),
                ipAddress);
    }

    private void recordAudit(
            UUID actorId,
            AuditAction action,
            UUID entityId,
            Map<String, Object> metadata,
            String ipAddress) {
        Optional<User> actor = actorId == null ? Optional.empty() : userRepository.findById(actorId);
        auditLogService.record(
                actor.orElse(null),
                actor.map(User::getEmail).orElse(null),
                action,
                AuditEntityType.EVENT,
                entityId != null ? entityId.toString() : null,
                metadata,
                ipAddress);
    }
}
