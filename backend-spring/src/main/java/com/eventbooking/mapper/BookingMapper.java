package com.eventbooking.mapper;

import com.eventbooking.dto.response.BookingDto;
import com.eventbooking.dto.response.BookingEventSummaryDto;
import com.eventbooking.entity.Booking;
import com.eventbooking.entity.Event;
import java.math.RoundingMode;

public final class BookingMapper {

    private BookingMapper() {}

    public static BookingDto toDto(Booking booking) {
        Event event = booking.getEvent();
        String unitPrice = booking.getUnitPrice().setScale(2, RoundingMode.HALF_UP).toPlainString();
        String totalPrice = booking.getTotalPrice().setScale(2, RoundingMode.HALF_UP).toPlainString();

        BookingEventSummaryDto eventSummary = new BookingEventSummaryDto(
                event.getId(),
                event.getEventCode(),
                event.getName(),
                event.getVenue(),
                event.getEventDateTime());

        return new BookingDto(
                booking.getId(),
                booking.getUser().getId(),
                event.getId(),
                booking.getTickets(),
                unitPrice,
                totalPrice,
                booking.getBookingDateTime(),
                booking.getStatus(),
                booking.getCreatedAt(),
                booking.getUpdatedAt(),
                eventSummary);
    }
}
