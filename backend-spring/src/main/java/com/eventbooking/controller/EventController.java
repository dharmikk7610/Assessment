package com.eventbooking.controller;

import com.eventbooking.dto.request.AddSeatsRequest;
import com.eventbooking.dto.request.CreateEventRequest;
import com.eventbooking.dto.request.EventSearchQuery;
import com.eventbooking.dto.request.UpdateEventRequest;
import com.eventbooking.dto.response.EventDto;
import com.eventbooking.dto.response.EventResponse;
import com.eventbooking.dto.response.PaginatedResponse;
import com.eventbooking.security.AuthenticatedUser;
import com.eventbooking.service.EventService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/events")
public class EventController {

    private final EventService eventService;

    public EventController(EventService eventService) {
        this.eventService = eventService;
    }

    @GetMapping
    public ResponseEntity<PaginatedResponse<EventDto>> listEvents(@Valid @ModelAttribute EventSearchQuery query) {
        return ResponseEntity.ok(eventService.search(query));
    }

    @GetMapping("/search")
    public ResponseEntity<PaginatedResponse<EventDto>> searchEvents(@Valid @ModelAttribute EventSearchQuery query) {
        return ResponseEntity.ok(eventService.search(query));
    }

    @GetMapping("/{id}")
    public ResponseEntity<EventResponse> getEventById(@PathVariable UUID id) {
        return ResponseEntity.ok(new EventResponse(eventService.getById(id)));
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EventResponse> createEvent(
            @Valid @RequestBody CreateEventRequest request,
            @AuthenticationPrincipal AuthenticatedUser principal,
            HttpServletRequest httpRequest) {
        UUID actorId = principal != null ? principal.id() : null;
        EventDto created = eventService.create(request, actorId, httpRequest.getRemoteAddr());
        return ResponseEntity.status(HttpStatus.CREATED).body(new EventResponse(created));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EventResponse> updateEvent(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateEventRequest request,
            @AuthenticationPrincipal AuthenticatedUser principal,
            HttpServletRequest httpRequest) {
        UUID actorId = principal != null ? principal.id() : null;
        EventDto updated = eventService.update(id, request, actorId, httpRequest.getRemoteAddr());
        return ResponseEntity.ok(new EventResponse(updated));
    }

    @PostMapping("/{id}/add-seats")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<EventResponse> addSeats(
            @PathVariable UUID id,
            @Valid @RequestBody AddSeatsRequest request,
            @AuthenticationPrincipal AuthenticatedUser principal,
            HttpServletRequest httpRequest) {
        UUID actorId = principal != null ? principal.id() : null;
        EventDto updated = eventService.addSeats(id, request, actorId, httpRequest.getRemoteAddr());
        return ResponseEntity.ok(new EventResponse(updated));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> deleteEvent(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthenticatedUser principal,
            HttpServletRequest httpRequest) {
        UUID actorId = principal != null ? principal.id() : null;
        eventService.delete(id, actorId, httpRequest.getRemoteAddr());
        return ResponseEntity.noContent().build();
    }
}
