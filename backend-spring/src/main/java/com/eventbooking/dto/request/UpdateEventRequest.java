package com.eventbooking.dto.request;

import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Locale;

public class UpdateEventRequest extends StrictRequest {

    @Pattern(
            regexp = "^[A-Z0-9-]{3,30}$",
            message = "Event code must be 3-30 uppercase alphanumeric characters or hyphens")
    private final String eventCode;

    @Size(min = 1, max = 150, message = "Event name must be 1-150 characters")
    private final String name;

    @Size(min = 1, max = 150, message = "Venue must be 1-150 characters")
    private final String venue;

    @Size(min = 1, max = 50, message = "Category must be 1-50 characters")
    private final String category;

    @Size(min = 1, max = 2000, message = "Description must be 1-2000 characters")
    private final String description;

    private final Instant eventDateTime;

    @DecimalMin(value = "0.00", message = "Ticket price cannot be negative")
    @DecimalMax(value = "99999999.99", message = "Ticket price exceeds maximum supported amount")
    @Digits(integer = 8, fraction = 2, message = "Ticket price must have at most 2 decimal places")
    private final BigDecimal ticketPrice;

    @JsonCreator(mode = JsonCreator.Mode.PROPERTIES)
    public UpdateEventRequest(
            @JsonProperty("eventCode") String eventCode,
            @JsonProperty("name") String name,
            @JsonProperty("venue") String venue,
            @JsonProperty("category") String category,
            @JsonProperty("description") String description,
            @JsonProperty("eventDateTime") Instant eventDateTime,
            @JsonProperty("ticketPrice") BigDecimal ticketPrice) {
        this.eventCode = eventCode == null ? null : eventCode.trim().toUpperCase(Locale.ROOT);
        this.name = name == null ? null : name.trim();
        this.venue = venue == null ? null : venue.trim();
        this.category = category == null ? null : category.trim();
        this.description = description == null ? null : description.trim();
        this.eventDateTime = eventDateTime;
        this.ticketPrice = ticketPrice;
    }

    @JsonIgnore
    @AssertTrue(message = "At least one field must be provided for update")
    public boolean isAnyFieldPresent() {
        return eventCode != null
                || name != null
                || venue != null
                || category != null
                || description != null
                || eventDateTime != null
                || ticketPrice != null;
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
}
