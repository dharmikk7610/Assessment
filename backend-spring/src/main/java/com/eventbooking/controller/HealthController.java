package com.eventbooking.controller;

import com.eventbooking.service.DatabaseHealthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@Tag(name = "Health", description = "Application and database availability probe")
public class HealthController {

    private final DatabaseHealthService databaseHealthService;

    public HealthController(DatabaseHealthService databaseHealthService) {
        this.databaseHealthService = databaseHealthService;
    }

    @GetMapping("/health")
    @Operation(summary = "Check API and PostgreSQL health")
    public ResponseEntity<HealthResponse> checkHealth() {
        boolean dbUp = databaseHealthService.isHealthy();
        HealthResponse body = new HealthResponse(dbUp ? "ok" : "degraded", dbUp ? "up" : "down");
        return ResponseEntity.status(dbUp ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).body(body);
    }

    public record HealthResponse(String status, String database) {}
}
