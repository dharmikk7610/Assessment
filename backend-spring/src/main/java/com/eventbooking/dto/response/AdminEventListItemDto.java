package com.eventbooking.dto.response;

import java.time.Instant;
import java.util.UUID;

public record AdminEventListItemDto(
        UUID id,
        String eventCode,
        String name,
        String venue,
        String category,
        String description,
        Instant eventDateTime,
        String ticketPrice,
        Integer totalSeats,
        Integer availableSeats,
        Instant createdAt,
        Instant updatedAt,
        long confirmedBookingsCount,
        long ticketsSold,
        String bookingRevenue) {}
