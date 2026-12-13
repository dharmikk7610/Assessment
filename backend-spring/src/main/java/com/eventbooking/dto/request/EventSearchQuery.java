package com.eventbooking.dto.request;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.time.Instant;
import org.springframework.format.annotation.DateTimeFormat;

public class EventSearchQuery {

    @Size(max = 150, message = "name filter is too long")
    private String name;

    @Size(max = 150, message = "venue filter is too long")
    private String venue;

    @Size(max = 50, message = "category filter is too long")
    private String category;

    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
    private Instant from;

    @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME)
    private Instant to;

    @DecimalMin(value = "0.00", message = "minPrice cannot be negative")
    private BigDecimal minPrice;

    @DecimalMin(value = "0.00", message = "maxPrice cannot be negative")
    private BigDecimal maxPrice;

    private boolean includePast = false;

    @Min(value = 1, message = "page must be at least 1")
    private int page = 1;

    @Min(value = 1, message = "limit must be at least 1")
    @Max(value = 50, message = "limit must be at most 50")
    private int limit = 10;

    @AssertTrue(message = "minPrice must be less than or equal to maxPrice")
    public boolean isPriceRangeValid() {
        return minPrice == null || maxPrice == null || minPrice.compareTo(maxPrice) <= 0;
    }

    @AssertTrue(message = "from date must be before or equal to to date")
    public boolean isDateRangeValid() {
        return from == null || to == null || !from.isAfter(to);
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = trimToNull(name);
    }

    public String getVenue() {
        return venue;
    }

    public void setVenue(String venue) {
        this.venue = trimToNull(venue);
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = trimToNull(category);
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

    public BigDecimal getMinPrice() {
        return minPrice;
    }

    public void setMinPrice(BigDecimal minPrice) {
        this.minPrice = minPrice;
    }

    public BigDecimal getMaxPrice() {
        return maxPrice;
    }

    public void setMaxPrice(BigDecimal maxPrice) {
        this.maxPrice = maxPrice;
    }

    public boolean isIncludePast() {
        return includePast;
    }

    public void setIncludePast(boolean includePast) {
        this.includePast = includePast;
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

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
