package com.eventbooking.dto.request;

import com.eventbooking.entity.Role;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;

public class AdminUsersQuery {

    @Size(max = 150, message = "q filter is too long")
    private String q;

    private Role role;

    @Min(value = 1, message = "page must be at least 1")
    private int page = 1;

    @Min(value = 1, message = "limit must be at least 1")
    @Max(value = 50, message = "limit must be at most 50")
    private int limit = 10;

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

    public Role getRole() {
        return role;
    }

    public void setRole(Role role) {
        this.role = role;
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
