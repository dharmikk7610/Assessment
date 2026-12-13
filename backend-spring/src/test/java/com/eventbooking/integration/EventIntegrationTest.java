package com.eventbooking.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.eventbooking.TestcontainersConfiguration;
import com.eventbooking.entity.Role;
import com.eventbooking.entity.User;
import com.eventbooking.repository.EventRepository;
import com.eventbooking.repository.UserRepository;
import com.eventbooking.security.JwtService;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class EventIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EventRepository eventRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    private String adminToken;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("TRUNCATE TABLE audit_logs, bookings, events, users CASCADE");
        User admin = userRepository.save(
                new User("Admin", "admin@example.com", passwordEncoder.encode("AdminPass1"), Role.ADMIN));
        adminToken = jwtService.generateToken(admin.getId(), Role.ADMIN);
    }

    @Test
    void crudSearchLikeEscapingAndConcurrentSeatAdditionsWorkAgainstPostgres() throws Exception {
        // Create 2 events (one containing literal '%' in name to verify LIKE escaping)
        MvcResult firstCreate = mockMvc.perform(post("/api/events")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "eventCode": "TECH-2030",
                                  "name": "100% Cloud Native",
                                  "venue": "Hall A",
                                  "category": "Conference",
                                  "description": "Cloud talks",
                                  "eventDateTime": "2030-09-15T10:00:00Z",
                                  "ticketPrice": 120.50,
                                  "totalSeats": 50
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.event.ticketPrice").value("120.50"))
                .andReturn();

        JsonNode createdJson = objectMapper.readTree(firstCreate.getResponse().getContentAsString());
        String eventId = createdJson.get("event").get("id").asText();

        mockMvc.perform(post("/api/events")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "eventCode": "JAZZ-2030",
                                  "name": "Midnight Jazz",
                                  "venue": "Blue Note",
                                  "category": "Music",
                                  "description": "Live quartet",
                                  "eventDateTime": "2030-10-15T19:00:00Z",
                                  "ticketPrice": 40,
                                  "totalSeats": 80
                                }
                                """))
                .andExpect(status().isCreated());

        // Search for literal "100%" only matches "100% Cloud Native" and NOT "Midnight Jazz"
        mockMvc.perform(get("/api/events/search").param("name", "100%"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.total").value(1))
                .andExpect(jsonPath("$.data[0].eventCode").value("TECH-2030"));

        // Update event
        mockMvc.perform(put("/api/events/" + eventId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"venue\":\"Grand Ballroom\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.event.venue").value("Grand Ballroom"));

        // Empty update rejected (400) & duplicate eventCode rejected (409)
        mockMvc.perform(put("/api/events/" + eventId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));

        mockMvc.perform(put("/api/events/" + eventId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"eventCode\":\"JAZZ-2030\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("DUPLICATE_EVENT_CODE"));

        // Concurrent add-seats (5 parallel requests of +10 seats -> must become 50 + 50 = 100)
        ExecutorService executor = Executors.newFixedThreadPool(5);
        List<Callable<Integer>> tasks = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            tasks.add(() -> mockMvc.perform(post("/api/events/" + eventId + "/add-seats")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"seats\":10}"))
                    .andReturn()
                    .getResponse()
                    .getStatus());
        }
        List<Future<Integer>> futures = executor.invokeAll(tasks);
        executor.shutdown();
        for (Future<Integer> future : futures) {
            assertThat(future.get()).isEqualTo(200);
        }

        mockMvc.perform(get("/api/events/" + eventId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.event.totalSeats").value(100))
                .andExpect(jsonPath("$.event.availableSeats").value(100));

        // Delete succeeds when event has no bookings
        mockMvc.perform(delete("/api/events/" + eventId)
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isNoContent());

        assertThat(eventRepository.findById(java.util.UUID.fromString(eventId))).isEmpty();
    }
}
