package com.eventbooking.dto.response;

import java.time.Instant;
import java.util.UUID;

public record AdminBookingEventDetailDto(
        UUID id,
        String eventCode,
        String name,
        String venue,
        Instant eventDateTime,
        String ticketPrice) {}
