package com.eventbooking.dto.response;

import com.eventbooking.entity.Role;
import java.time.Instant;
import java.util.UUID;

public record AdminUserSummaryDto(
        UUID id,
        String name,
        String email,
        Role role,
        Instant createdAt,
        Instant updatedAt,
        long bookingsCount) {}
