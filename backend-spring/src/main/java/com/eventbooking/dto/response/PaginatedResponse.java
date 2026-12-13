package com.eventbooking.dto.response;

import java.util.List;

public record PaginatedResponse<T>(List<T> data, PaginationMeta pagination) {}
