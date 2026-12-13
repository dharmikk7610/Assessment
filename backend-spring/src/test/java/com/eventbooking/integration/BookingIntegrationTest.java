package com.eventbooking.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.eventbooking.TestcontainersConfiguration;
import com.eventbooking.entity.Event;
import com.eventbooking.entity.Role;
import com.eventbooking.entity.User;
import com.eventbooking.repository.EventRepository;
import com.eventbooking.repository.UserRepository;
import com.eventbooking.security.JwtService;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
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
class BookingIntegrationTest {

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

    private User user;
    private String userToken;
    private String adminToken;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("TRUNCATE TABLE audit_logs, bookings, events, users CASCADE");
        User admin = userRepository.save(
                new User("Admin", "admin@example.com", passwordEncoder.encode("AdminPass1"), Role.ADMIN));
        user = userRepository.save(
                new User("Asha", "asha@example.com", passwordEncoder.encode("UserPass1"), Role.USER));
        adminToken = jwtService.generateToken(admin.getId(), Role.ADMIN);
        userToken = jwtService.generateToken(user.getId(), Role.USER);
    }

    @Test
    void preservesPriceSnapshotBlocksEventDeleteWithBookingsAndRejectsDeletedUserJwt() throws Exception {
        Event event = eventRepository.save(new Event(
                "SNAP-1",
                "Snapshot Concert",
                "Arena",
                "Music",
                "Live show",
                Instant.parse("2030-09-01T18:00:00Z"),
                new BigDecimal("100.00"),
                10,
                10));

        // Book 2 tickets @ 100.00 -> totalPrice 200.00
        MvcResult bookResult = mockMvc.perform(post("/api/events/" + event.getId() + "/book")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tickets\":2}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.booking.unitPrice").value("100.00"))
                .andExpect(jsonPath("$.booking.totalPrice").value("200.00"))
                .andReturn();

        String bookingId = objectMapper
                .readTree(bookResult.getResponse().getContentAsString())
                .get("booking")
                .get("id")
                .asText();

        // Admin raises ticket price to 250.00 -> user's booking snapshot remains 100.00 / 200.00
        mockMvc.perform(put("/api/events/" + event.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"ticketPrice\":250}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/bookings/me").header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].unitPrice").value("100.00"))
                .andExpect(jsonPath("$.data[0].totalPrice").value("200.00"));

        // Event with booking cannot be deleted
        mockMvc.perform(delete("/api/events/" + event.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("EVENT_HAS_BOOKINGS"));

        // Deleted user presenting still-valid JWT gets 401 USER_NOT_FOUND without mutating seats
        String ghostToken = jwtService.generateToken(UUID.randomUUID(), Role.USER);
        mockMvc.perform(post("/api/events/" + event.getId() + "/book")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + ghostToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tickets\":1}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("USER_NOT_FOUND"));

        assertThat(eventRepository.findById(event.getId()).orElseThrow().getAvailableSeats()).isEqualTo(8);

        // Cancel restores seats cleanly; double cancel returns 409 ALREADY_CANCELLED
        mockMvc.perform(post("/api/bookings/" + bookingId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.status").value("CANCELLED"));

        assertThat(eventRepository.findById(event.getId()).orElseThrow().getAvailableSeats()).isEqualTo(10);

        mockMvc.perform(post("/api/bookings/" + bookingId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("ALREADY_CANCELLED"));

        // Another user cannot cancel someone else's confirmed booking (403 NOT_BOOKING_OWNER)
        User secondUser = userRepository.save(
                new User("Ravi", "ravi@example.com", passwordEncoder.encode("UserPass2"), Role.USER));
        String secondToken = jwtService.generateToken(secondUser.getId(), Role.USER);

        MvcResult secondBookResult = mockMvc.perform(post("/api/events/" + event.getId() + "/book")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tickets\":1}"))
                .andExpect(status().isCreated())
                .andReturn();
        String confirmedBookingId = objectMapper
                .readTree(secondBookResult.getResponse().getContentAsString())
                .get("booking")
                .get("id")
                .asText();

        mockMvc.perform(post("/api/bookings/" + confirmedBookingId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + secondToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("NOT_BOOKING_OWNER"));

        // Already-started event booking cannot be cancelled (409 EVENT_STARTED)
        jdbcTemplate.update(
                "UPDATE events SET event_date_time = ? WHERE id = ?",
                java.sql.Timestamp.from(Instant.now().minusSeconds(600)),
                event.getId());
        mockMvc.perform(post("/api/bookings/" + confirmedBookingId + "/cancel")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("EVENT_STARTED"));
    }

    @Test
    void preventsOversellingAndDuplicateSeatRestorationUnderConcurrency() throws Exception {
        Event scarce = eventRepository.save(new Event(
                "RACE-1",
                "Scarce Show",
                "Club",
                "Music",
                "Few seats",
                Instant.parse("2030-09-01T18:00:00Z"),
                new BigDecimal("50.00"),
                3,
                3));

        ExecutorService pool = Executors.newFixedThreadPool(6);
        List<Callable<Integer>> bookingTasks = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            bookingTasks.add(() -> mockMvc.perform(post("/api/events/" + scarce.getId() + "/book")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"tickets\":1}"))
                    .andReturn()
                    .getResponse()
                    .getStatus());
        }

        List<Integer> statuses = new ArrayList<>();
        for (Future<Integer> future : pool.invokeAll(bookingTasks)) {
            statuses.add(future.get());
        }

        assertThat(statuses.stream().filter(s -> s == 201).count()).isEqualTo(3);
        assertThat(statuses.stream().filter(s -> s == 409).count()).isEqualTo(3);
        assertThat(eventRepository.findById(scarce.getId()).orElseThrow().getAvailableSeats()).isZero();

        // Pick one confirmed booking and run 4 concurrent cancels -> seats must become 1 (restored once!)
        String bookingId = jdbcTemplate.queryForObject(
                "SELECT id::text FROM bookings WHERE event_id = ? LIMIT 1", String.class, scarce.getId());

        List<Callable<Integer>> cancelTasks = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            cancelTasks.add(() -> mockMvc.perform(post("/api/bookings/" + bookingId + "/cancel")
                            .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken))
                    .andReturn()
                    .getResponse()
                    .getStatus());
        }
        List<Integer> cancelStatuses = new ArrayList<>();
        for (Future<Integer> future : pool.invokeAll(cancelTasks)) {
            cancelStatuses.add(future.get());
        }
        pool.shutdown();

        assertThat(cancelStatuses.stream().filter(s -> s == 200).count()).isEqualTo(1);
        assertThat(cancelStatuses.stream().filter(s -> s == 409).count()).isEqualTo(3);
        assertThat(eventRepository.findById(scarce.getId()).orElseThrow().getAvailableSeats()).isEqualTo(1);
    }
}
