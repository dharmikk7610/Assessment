package com.eventbooking.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.eventbooking.config.SecurityConfig;
import com.eventbooking.dto.response.AdminBookingDetailDto;
import com.eventbooking.dto.response.AdminBookingEventDetailDto;
import com.eventbooking.dto.response.AdminBookingUserDetailDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.BookingStatusDistributionDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.ChartsDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.RecentDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.SummaryDto;
import com.eventbooking.dto.response.AdminUserDetailDto;
import com.eventbooking.dto.response.AuditLogDto;
import com.eventbooking.dto.response.PaginatedResponse;
import com.eventbooking.dto.response.PaginationMeta;
import com.eventbooking.entity.BookingStatus;
import com.eventbooking.entity.Role;
import com.eventbooking.security.AuthenticatedUser;
import com.eventbooking.security.JwtAuthenticationFilter;
import com.eventbooking.security.JwtService;
import com.eventbooking.service.AdminService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(AdminController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
class AdminControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private AdminService adminService;

    @MockitoBean
    private JwtService jwtService;

    @Test
    void enforcesAdminRoleAcrossAllAdminEndpoints() throws Exception {
        UUID userId = UUID.randomUUID();
        when(jwtService.verifyToken("user-jwt")).thenReturn(new AuthenticatedUser(userId, Role.USER));

        for (String path : List.of(
                "/api/admin/dashboard/stats",
                "/api/admin/events",
                "/api/admin/users",
                "/api/admin/bookings",
                "/api/admin/activity-logs")) {
            mockMvc.perform(get(path)).andExpect(status().isUnauthorized());
            mockMvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, "Bearer user-jwt"))
                    .andExpect(status().isForbidden())
                    .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
        }
    }

    @Test
    void validatesFilterRangesAndReturnsDashboardAndDetailEnvelopesForAdmin() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        UUID bookingId = UUID.randomUUID();
        UUID eventId = UUID.randomUUID();
        when(jwtService.verifyToken("admin-jwt")).thenReturn(new AuthenticatedUser(adminId, Role.ADMIN));

        mockMvc.perform(get("/api/admin/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-jwt")
                        .param("from", "2030-05-10T00:00:00Z")
                        .param("to", "2030-05-01T00:00:00Z"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        mockMvc.perform(get("/api/admin/activity-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-jwt")
                        .param("from", "2030-05-10T00:00:00Z")
                        .param("to", "2030-05-01T00:00:00Z"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        AdminDashboardStatsDto stats = new AdminDashboardStatsDto(
                new SummaryDto(5, 3, 2, 1, 4, 3, 1, 7, 120, "350.00"),
                new ChartsDto(new BookingStatusDistributionDto(3, 1), List.of(), List.of()),
                new RecentDto(List.of(), List.of(), List.of()));
        when(adminService.getDashboardStats()).thenReturn(stats);

        mockMvc.perform(get("/api/admin/dashboard/stats")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-jwt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.bookingRevenue").value("350.00"))
                .andExpect(jsonPath("$.charts.bookingStatusDistribution.confirmed").value(3));

        Instant now = Instant.parse("2030-01-01T00:00:00Z");
        when(adminService.getUserById(userId))
                .thenReturn(new AdminUserDetailDto(
                        userId, "Asha", "asha@example.com", Role.USER, now, now, 2, 1, "100.00"));
        mockMvc.perform(get("/api/admin/users/" + userId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-jwt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.totalSpent").value("100.00"));

        when(adminService.getBookingById(bookingId))
                .thenReturn(new AdminBookingDetailDto(
                        bookingId,
                        userId,
                        eventId,
                        2,
                        "50.00",
                        "100.00",
                        now,
                        BookingStatus.CONFIRMED,
                        now,
                        now,
                        new AdminBookingUserDetailDto(userId, "Asha", "asha@example.com", Role.USER),
                        new AdminBookingEventDetailDto(
                                eventId, "EVT-1", "Show", "Hall", now.plusSeconds(3600), "55.00")));
        mockMvc.perform(get("/api/admin/bookings/" + bookingId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-jwt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.user.role").value("USER"))
                .andExpect(jsonPath("$.booking.event.ticketPrice").value("55.00"));

        when(adminService.listActivityLogs(any()))
                .thenReturn(new PaginatedResponse<AuditLogDto>(List.of(), new PaginationMeta(1, 10, 0, 0)));
        mockMvc.perform(get("/api/admin/activity-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-jwt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.total").value(0));
    }
}
