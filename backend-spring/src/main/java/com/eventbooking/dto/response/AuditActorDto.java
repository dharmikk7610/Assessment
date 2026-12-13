package com.eventbooking.dto.response;

import java.util.UUID;

public record AuditActorDto(UUID id, String name, String email) {}
