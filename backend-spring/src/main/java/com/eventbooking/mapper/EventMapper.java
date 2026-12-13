package com.eventbooking.mapper;

import com.eventbooking.dto.response.EventDto;
import com.eventbooking.entity.Event;
import java.math.RoundingMode;

public final class EventMapper {

    private EventMapper() {}

    public static EventDto toDto(Event event) {
        String price = event.getTicketPrice().setScale(2, RoundingMode.HALF_UP).toPlainString();
        return new EventDto(
                event.getId(),
                event.getEventCode(),
                event.getName(),
                event.getVenue(),
                event.getCategory(),
                event.getDescription(),
                event.getEventDateTime(),
                price,
                event.getTotalSeats(),
                event.getAvailableSeats(),
                event.getCreatedAt(),
                event.getUpdatedAt());
    }
}
