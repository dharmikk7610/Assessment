package com.eventbooking.controller;

import com.eventbooking.dto.request.AdminActivityLogsQuery;
import com.eventbooking.dto.request.AdminBookingsQuery;
import com.eventbooking.dto.request.AdminEventsQuery;
import com.eventbooking.dto.request.AdminUsersQuery;
import com.eventbooking.dto.response.AdminBookingDetailResponse;
import com.eventbooking.dto.response.AdminBookingItemDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto;
import com.eventbooking.dto.response.AdminEventListItemDto;
import com.eventbooking.dto.response.AdminUserDetailResponse;
import com.eventbooking.dto.response.AdminUserSummaryDto;
import com.eventbooking.dto.response.AuditLogDto;
import com.eventbooking.dto.response.BookingDto;
import com.eventbooking.dto.response.PaginatedResponse;
import com.eventbooking.service.AdminService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.ModelAttribute;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
@Validated
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping("/dashboard/stats")
    public ResponseEntity<AdminDashboardStatsDto> getDashboardStats() {
        return ResponseEntity.ok(adminService.getDashboardStats());
    }

    @GetMapping("/events")
    public ResponseEntity<PaginatedResponse<AdminEventListItemDto>> listEvents(
            @Valid @ModelAttribute AdminEventsQuery query) {
        return ResponseEntity.ok(adminService.listEvents(query));
    }

    @GetMapping("/users")
    public ResponseEntity<PaginatedResponse<AdminUserSummaryDto>> listUsers(
            @Valid @ModelAttribute AdminUsersQuery query) {
        return ResponseEntity.ok(adminService.listUsers(query));
    }

    @GetMapping("/users/{id}")
    public ResponseEntity<AdminUserDetailResponse> getUserById(@PathVariable UUID id) {
        return ResponseEntity.ok(new AdminUserDetailResponse(adminService.getUserById(id)));
    }

    @GetMapping("/users/{id}/bookings")
    public ResponseEntity<PaginatedResponse<BookingDto>> getUserBookings(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "page must be at least 1") int page,
            @RequestParam(defaultValue = "10")
                    @Min(value = 1, message = "limit must be at least 1")
                    @Max(value = 50, message = "limit must be at most 50")
                    int limit) {
        return ResponseEntity.ok(adminService.getUserBookings(id, page, limit));
    }

    @GetMapping("/bookings")
    public ResponseEntity<PaginatedResponse<AdminBookingItemDto>> listBookings(
            @Valid @ModelAttribute AdminBookingsQuery query) {
        return ResponseEntity.ok(adminService.listBookings(query));
    }

    @GetMapping("/bookings/{id}")
    public ResponseEntity<AdminBookingDetailResponse> getBookingById(@PathVariable UUID id) {
        return ResponseEntity.ok(new AdminBookingDetailResponse(adminService.getBookingById(id)));
    }

    @GetMapping("/activity-logs")
    public ResponseEntity<PaginatedResponse<AuditLogDto>> listActivityLogs(
            @Valid @ModelAttribute AdminActivityLogsQuery query) {
        return ResponseEntity.ok(adminService.listActivityLogs(query));
    }
}
