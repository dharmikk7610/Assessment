package com.eventbooking.dto.response;

import com.eventbooking.entity.BookingStatus;
import java.time.Instant;
import java.util.UUID;

public record AdminBookingDetailDto(
        UUID id,
        UUID userId,
        UUID eventId,
        Integer tickets,
        String unitPrice,
        String totalPrice,
        Instant bookingDateTime,
        BookingStatus status,
        Instant createdAt,
        Instant updatedAt,
        AdminBookingUserDetailDto user,
        AdminBookingEventDetailDto event) {}
