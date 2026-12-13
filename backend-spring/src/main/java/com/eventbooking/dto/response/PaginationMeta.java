package com.eventbooking.dto.response;

import org.springframework.data.domain.Page;

public record PaginationMeta(int page, int limit, long total, int totalPages) {

    public static PaginationMeta from(Page<?> page) {
        return new PaginationMeta(
                page.getNumber() + 1,
                page.getSize(),
                page.getTotalElements(),
                page.getTotalPages());
    }
}
