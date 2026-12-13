package com.eventbooking.service;

import com.eventbooking.entity.AuditAction;
import com.eventbooking.entity.AuditEntityType;
import com.eventbooking.entity.AuditLog;
import com.eventbooking.entity.User;
import com.eventbooking.repository.AuditLogRepository;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.stereotype.Service;

@Service
public class AuditLogService {

    private static final int MAX_IP_LENGTH = 45;
    private static final Set<String> SENSITIVE_KEY_FRAGMENTS =
            Set.of("password", "token", "secret", "authorization", "cookie");

    private final AuditLogRepository auditLogRepository;

    public AuditLogService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    public void record(
            User actor,
            String actorEmail,
            AuditAction action,
            AuditEntityType entityType,
            String entityId,
            Map<String, Object> metadata,
            String ipAddress) {
        Map<String, Object> sanitized = sanitizeMetadata(metadata);
        String safeIp =
                ipAddress != null && ipAddress.length() > MAX_IP_LENGTH
                        ? ipAddress.substring(0, MAX_IP_LENGTH)
                        : ipAddress;
        AuditLog log = new AuditLog(actor, actorEmail, action, entityType, entityId, sanitized, safeIp);
        auditLogRepository.save(log);
    }

    private static Map<String, Object> sanitizeMetadata(Map<String, Object> metadata) {
        if (metadata == null || metadata.isEmpty()) {
            return null;
        }
        Map<String, Object> sanitized = new LinkedHashMap<>();
        metadata.forEach((key, value) -> {
            if (isSensitiveKey(key)) {
                return;
            }
            if (value instanceof Map<?, ?> nestedMap) {
                Map<String, Object> converted = new LinkedHashMap<>();
                nestedMap.forEach((k, v) -> converted.put(String.valueOf(k), v));
                sanitized.put(key, sanitizeMetadata(converted));
            } else {
                sanitized.put(key, value);
            }
        });
        return sanitized;
    }

    private static boolean isSensitiveKey(String key) {
        if (key == null) {
            return false;
        }
        String lower = key.toLowerCase(Locale.ROOT);
        return SENSITIVE_KEY_FRAGMENTS.stream().anyMatch(lower::contains);
    }
}
