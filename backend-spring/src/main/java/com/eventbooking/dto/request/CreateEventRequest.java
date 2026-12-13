package com.eventbooking.dto.request;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Locale;

public class CreateEventRequest extends StrictRequest {

    public static final int MAX_SEATS = 1_000_000;

    @NotBlank(message = "Event code is required")
    @Pattern(
            regexp = "^[A-Z0-9-]{3,30}$",
            message = "Event code must be 3-30 uppercase alphanumeric characters or hyphens")
    private final String eventCode;

    @NotBlank(message = "Event name is required")
    @Size(max = 150, message = "Event name must be at most 150 characters")
    private final String name;

    @NotBlank(message = "Venue is required")
    @Size(max = 150, message = "Venue must be at most 150 characters")
    private final String venue;

    @NotBlank(message = "Category is required")
    @Size(max = 50, message = "Category must be at most 50 characters")
    private final String category;

    @NotBlank(message = "Description is required")
    @Size(max = 2000, message = "Description must be at most 2000 characters")
    private final String description;

    @NotNull(message = "Event date and time is required")
    private final Instant eventDateTime;

    @NotNull(message = "Ticket price is required")
    @DecimalMin(value = "0.00", message = "Ticket price cannot be negative")
    @DecimalMax(value = "99999999.99", message = "Ticket price exceeds maximum supported amount")
    @Digits(integer = 8, fraction = 2, message = "Ticket price must have at most 2 decimal places")
    private final BigDecimal ticketPrice;

    @NotNull(message = "Total seats is required")
    @Min(value = 1, message = "Total seats must be at least 1")
    @Max(value = MAX_SEATS, message = "Total seats cannot exceed " + MAX_SEATS)
    private final Integer totalSeats;

    @JsonCreator(mode = JsonCreator.Mode.PROPERTIES)
    public CreateEventRequest(
            @JsonProperty("eventCode") String eventCode,
            @JsonProperty("name") String name,
            @JsonProperty("venue") String venue,
            @JsonProperty("category") String category,
            @JsonProperty("description") String description,
            @JsonProperty("eventDateTime") Instant eventDateTime,
            @JsonProperty("ticketPrice") BigDecimal ticketPrice,
            @JsonProperty("totalSeats") Integer totalSeats) {
        this.eventCode = eventCode == null ? null : eventCode.trim().toUpperCase(Locale.ROOT);
        this.name = name == null ? null : name.trim();
        this.venue = venue == null ? null : venue.trim();
        this.category = category == null ? null : category.trim();
        this.description = description == null ? null : description.trim();
        this.eventDateTime = eventDateTime;
        this.ticketPrice = ticketPrice;
        this.totalSeats = totalSeats;
    }

    public String getEventCode() {
        return eventCode;
    }

    public String getName() {
        return name;
    }

    public String getVenue() {
        return venue;
    }

    public String getCategory() {
        return category;
    }

    public String getDescription() {
        return description;
    }

    public Instant getEventDateTime() {
        return eventDateTime;
    }

    public BigDecimal getTicketPrice() {
        return ticketPrice;
    }

    public Integer getTotalSeats() {
        return totalSeats;
    }
}
