package com.eventbooking.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.eventbooking.config.SecurityConfig;
import com.eventbooking.dto.response.EventDto;
import com.eventbooking.dto.response.PaginatedResponse;
import com.eventbooking.dto.response.PaginationMeta;
import com.eventbooking.entity.Role;
import com.eventbooking.security.AuthenticatedUser;
import com.eventbooking.security.JwtAuthenticationFilter;
import com.eventbooking.security.JwtService;
import com.eventbooking.service.EventService;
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

@WebMvcTest(EventController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class})
class EventControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private EventService eventService;

    @MockitoBean
    private JwtService jwtService;

    @Test
    void listsAndSearchesEventsPubliclyAndValidatesSearchRanges() throws Exception {
        EventDto sample = sampleEventDto();
        when(eventService.search(any()))
                .thenReturn(new PaginatedResponse<>(List.of(sample), new PaginationMeta(1, 10, 1, 1)));

        mockMvc.perform(get("/api/events"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].eventCode").value("EVT-101"))
                .andExpect(jsonPath("$.data[0].ticketPrice").value("75.00"))
                .andExpect(jsonPath("$.pagination.total").value(1));

        mockMvc.perform(get("/api/events/search")
                        .param("minPrice", "100")
                        .param("maxPrice", "50"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        mockMvc.perform(get("/api/events/search")
                        .param("from", "2030-05-10T00:00:00Z")
                        .param("to", "2030-05-01T00:00:00Z"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));
    }

    @Test
    void enforcesAdminAuthorizationAndRejectsUnknownUpdateFields() throws Exception {
        UUID adminId = UUID.randomUUID();
        UUID userId = UUID.randomUUID();
        when(jwtService.verifyToken("user-jwt")).thenReturn(new AuthenticatedUser(userId, Role.USER));
        when(jwtService.verifyToken("admin-jwt")).thenReturn(new AuthenticatedUser(adminId, Role.ADMIN));

        String createPayload = """
                {
                  "eventCode": "EVT-101",
                  "name": "Dev Summit",
                  "venue": "Bengaluru",
                  "category": "Tech",
                  "description": "Engineering talks",
                  "eventDateTime": "2030-08-01T10:00:00Z",
                  "ticketPrice": 75,
                  "totalSeats": 100
                }
                """;

        mockMvc.perform(post("/api/events")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createPayload))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/events")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer user-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createPayload))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));

        EventDto dto = sampleEventDto();
        when(eventService.create(any(), eq(adminId), any())).thenReturn(dto);

        mockMvc.perform(post("/api/events")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createPayload))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.event.eventCode").value("EVT-101"));

        mockMvc.perform(put("/api/events/" + dto.id())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-jwt")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"totalSeats\":500}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        doNothing().when(eventService).delete(eq(dto.id()), eq(adminId), any());
        mockMvc.perform(delete("/api/events/" + dto.id())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer admin-jwt"))
                .andExpect(status().isNoContent());
    }

    private static EventDto sampleEventDto() {
        Instant now = Instant.parse("2030-01-01T00:00:00Z");
        return new EventDto(
                UUID.randomUUID(),
                "EVT-101",
                "Dev Summit",
                "Bengaluru",
                "Tech",
                "Engineering talks",
                Instant.parse("2030-08-01T10:00:00Z"),
                "75.00",
                100,
                100,
                now,
                now);
    }
}
