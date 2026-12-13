package com.eventbooking.dto.request;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public class AddSeatsRequest extends StrictRequest {

    @NotNull(message = "seats is required")
    @Min(value = 1, message = "seats must be at least 1")
    @Max(value = CreateEventRequest.MAX_SEATS, message = "seats must be at most " + CreateEventRequest.MAX_SEATS)
    private final Integer seats;

    @JsonCreator(mode = JsonCreator.Mode.PROPERTIES)
    public AddSeatsRequest(@JsonProperty("seats") Integer seats) {
        this.seats = seats;
    }

    public Integer getSeats() {
        return seats;
    }
}
