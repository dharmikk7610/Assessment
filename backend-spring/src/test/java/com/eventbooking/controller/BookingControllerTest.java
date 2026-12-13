package com.eventbooking.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.eventbooking.config.SecurityConfig;
import com.eventbooking.dto.response.BookingDto;
import com.eventbooking.dto.response.BookingEventSummaryDto;
import com.eventbooking.dto.response.PaginatedResponse;
import com.eventbooking.dto.response.PaginationMeta;
import com.eventbooking.entity.BookingStatus;
import com.eventbooking.entity.Role;
import com.eventbooking.security.AuthenticatedUser;
import com.eventbooking.security.JwtAuthenticationFilter;
import com.eventbooking.security.JwtService;
import com.eventbooking.service.BookingService;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(BookingController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
class BookingControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private BookingService bookingService;

    @MockitoBean
    private JwtService jwtService;

    @Test
    void protectsBookingRoutesAndValidatesStrictIntegerTicketCount() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID eventId = UUID.randomUUID();
        when(jwtService.verifyToken("user-jwt")).thenReturn(new AuthenticatedUser(userId, Role.USER));

        mockMvc.perform(post("/api/events/" + eventId + "/book")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tickets\":2}"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/events/" + eventId + "/book")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer user-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tickets\":0}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        mockMvc.perform(post("/api/events/" + eventId + "/book")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer user-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tickets\":1.5}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/events/" + eventId + "/book")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer user-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tickets\":2,\"unitPrice\":0.01}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        BookingDto sample = sampleBooking(userId, eventId);
        when(bookingService.book(eq(userId), eq(eventId), any(), any())).thenReturn(sample);

        mockMvc.perform(post("/api/events/" + eventId + "/book")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer user-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tickets\":2}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.booking.totalPrice").value("100.00"))
                .andExpect(jsonPath("$.booking.status").value("CONFIRMED"));
    }

    @Test
    void listsMyBookingsAndCancelsBooking() throws Exception {
        UUID userId = UUID.randomUUID();
        UUID eventId = UUID.randomUUID();
        when(jwtService.verifyToken("user-jwt")).thenReturn(new AuthenticatedUser(userId, Role.USER));

        BookingDto sample = sampleBooking(userId, eventId);
        when(bookingService.listForUser(eq(userId), eq(1), eq(10)))
                .thenReturn(new PaginatedResponse<>(List.of(sample), new PaginationMeta(1, 10, 1, 1)));

        mockMvc.perform(get("/api/bookings/me").header(HttpHeaders.AUTHORIZATION, "Bearer user-jwt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].tickets").value(2))
                .andExpect(jsonPath("$.data[0].event.eventCode").value("SUM-1"));

        BookingDto cancelled = new BookingDto(
                sample.id(),
                sample.userId(),
                sample.eventId(),
                sample.tickets(),
                sample.unitPrice(),
                sample.totalPrice(),
                sample.bookingDateTime(),
                BookingStatus.CANCELLED,
                sample.createdAt(),
                sample.updatedAt(),
                sample.event());
        when(bookingService.cancel(eq(userId), eq(sample.id()), any())).thenReturn(cancelled);

        mockMvc.perform(post("/api/bookings/" + sample.id() + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer user-jwt"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.status").value("CANCELLED"));
    }

    private static BookingDto sampleBooking(UUID userId, UUID eventId) {
        Instant now = Instant.parse("2030-01-01T10:00:00Z");
        return new BookingDto(
                UUID.randomUUID(),
                userId,
                eventId,
                2,
                "50.00",
                "100.00",
                now,
                BookingStatus.CONFIRMED,
                now,
                now,
                new BookingEventSummaryDto(eventId, "SUM-1", "Summit", "Hall", Instant.parse("2030-08-01T10:00:00Z")));
    }
}
