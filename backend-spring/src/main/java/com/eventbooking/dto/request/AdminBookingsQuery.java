package com.eventbooking.dto.request;

import com.eventbooking.entity.BookingStatus;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import org.springframework.format.annotation.DateTimeFormat;

public class AdminBookingsQuery {

    @Size(max = 150, message = "q filter is too long")
    private String q;

    private BookingStatus status;

    private UUID eventId;

    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
    private Instant from;

    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
    private Instant to;

    @Min(value = 1, message = "page must be at least 1")
    private int page = 1;

    @Min(value = 1, message = "limit must be at least 1")
    @Max(value = 50, message = "limit must be at most 50")
    private int limit = 10;

    @AssertTrue(message = "from must be before or equal to to")
    public boolean isDateRangeValid() {
        return from == null || to == null || !from.isAfter(to);
    }

    public String getQ() {
        return q;
    }

    public void setQ(String q) {
        if (q == null) {
            this.q = null;
        } else {
            String trimmed = q.trim();
            this.q = trimmed.isEmpty() ? null : trimmed;
        }
    }

    public BookingStatus getStatus() {
        return status;
    }

    public void setStatus(BookingStatus status) {
        this.status = status;
    }

    public UUID getEventId() {
        return eventId;
    }

    public void setEventId(UUID eventId) {
        this.eventId = eventId;
    }

    public Instant getFrom() {
        return from;
    }

    public void setFrom(Instant from) {
        this.from = from;
    }

    public Instant getTo() {
        return to;
    }

    public void setTo(Instant to) {
        this.to = to;
    }

    public int getPage() {
        return page;
    }

    public void setPage(int page) {
        this.page = page;
    }

    public int getLimit() {
        return limit;
    }

    public void setLimit(int limit) {
        this.limit = limit;
    }
}
