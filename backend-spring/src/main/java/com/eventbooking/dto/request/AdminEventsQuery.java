package com.eventbooking.dto.request;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public class AdminEventsQuery {

    @Size(max = 150, message = "q filter is too long")
    private String q;

    @Size(max = 50, message = "category filter is too long")
    private String category;

    @Pattern(regexp = "all|upcoming|past|sold_out", message = "status must be all, upcoming, past, or sold_out")
    private String status = "all";

    @Min(value = 1, message = "page must be at least 1")
    private int page = 1;

    @Min(value = 1, message = "limit must be at least 1")
    @Max(value = 50, message = "limit must be at most 50")
    private int limit = 10;

    public String getQ() {
        return q;
    }

    public void setQ(String q) {
        this.q = trimToNull(q);
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = trimToNull(category);
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = (status == null || status.isBlank()) ? "all" : status.trim();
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
