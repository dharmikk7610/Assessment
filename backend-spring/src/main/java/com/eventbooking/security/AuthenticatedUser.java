package com.eventbooking.security;

import com.eventbooking.entity.Role;
import java.util.UUID;

public record AuthenticatedUser(UUID id, Role role) {}
