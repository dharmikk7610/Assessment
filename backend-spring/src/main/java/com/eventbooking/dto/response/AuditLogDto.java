package com.eventbooking.dto.response;

import com.eventbooking.entity.AuditAction;
import com.eventbooking.entity.AuditEntityType;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;

public record AuditLogDto(
        UUID id,
        UUID actorId,
        String actorEmail,
        AuditAction action,
        AuditEntityType entityType,
        String entityId,
        Map<String, Object> metadata,
        String ipAddress,
        Instant createdAt,
        AuditActorDto actor) {}
