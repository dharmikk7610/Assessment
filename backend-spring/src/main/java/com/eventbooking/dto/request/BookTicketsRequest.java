package com.eventbooking.dto.request;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public class BookTicketsRequest extends StrictRequest {

    @NotNull(message = "tickets is required")
    @Min(value = 1, message = "tickets must be at least 1")
    @Max(value = CreateEventRequest.MAX_SEATS, message = "tickets must be at most " + CreateEventRequest.MAX_SEATS)
    private final Integer tickets;

    @JsonCreator(mode = JsonCreator.Mode.PROPERTIES)
    public BookTicketsRequest(@JsonProperty("tickets") Integer tickets) {
        this.tickets = tickets;
    }

    public Integer getTickets() {
        return tickets;
    }
}
