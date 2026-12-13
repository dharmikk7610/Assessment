package com.eventbooking.dto.response;

import com.eventbooking.entity.Role;
import java.util.UUID;

public record AdminBookingUserDetailDto(UUID id, String name, String email, Role role) {}
