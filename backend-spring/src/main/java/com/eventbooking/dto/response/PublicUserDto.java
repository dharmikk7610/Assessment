package com.eventbooking.dto.response;

import com.eventbooking.entity.Role;
import java.time.Instant;
import java.util.UUID;

public record PublicUserDto(UUID id, String name, String email, Role role, Instant createdAt) {}
