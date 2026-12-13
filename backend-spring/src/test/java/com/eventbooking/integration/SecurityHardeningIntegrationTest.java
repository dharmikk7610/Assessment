package com.eventbooking.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.eventbooking.TestcontainersConfiguration;
import com.eventbooking.entity.Event;
import com.eventbooking.entity.Role;
import com.eventbooking.entity.User;
import com.eventbooking.repository.BookingRepository;
import com.eventbooking.repository.EventRepository;
import com.eventbooking.repository.UserRepository;
import com.eventbooking.security.JwtService;
import java.math.BigDecimal;
import java.time.Instant;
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

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityHardeningIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EventRepository eventRepository;

    @Autowired
    private BookingRepository bookingRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtService jwtService;

    private String adminToken;
    private String userToken;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("TRUNCATE TABLE audit_logs, bookings, events, users CASCADE");
        User admin = userRepository.save(
                new User("Admin", "admin@example.com", passwordEncoder.encode("AdminPass1"), Role.ADMIN));
        User user = userRepository.save(
                new User("Asha", "asha@example.com", passwordEncoder.encode("UserPass1"), Role.USER));
        adminToken = jwtService.generateToken(admin.getId(), Role.ADMIN);
        userToken = jwtService.generateToken(user.getId(), Role.USER);
    }

    @Test
    void enforcesSecurityHeadersAndStrictCorsAllowlist() throws Exception {
        mockMvc.perform(get("/health"))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"));

        mockMvc.perform(options("/api/events")
                        .header(HttpHeaders.ORIGIN, "http://localhost:5173")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));

        mockMvc.perform(options("/api/events")
                        .header(HttpHeaders.ORIGIN, "https://evil.example.com")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
    }

    @Test
    void concurrentEventDeletionAndBookingPreservesReferentialIntegrityWithout500() throws Exception {
        Event event = eventRepository.save(new Event(
                "DEL-RACE",
                "Delete vs Book",
                "Hall",
                "Tech",
                "Concurrency test",
                Instant.parse("2030-10-01T18:00:00Z"),
                new BigDecimal("40.00"),
                5,
                5));

        ExecutorService pool = Executors.newFixedThreadPool(2);
        Callable<Integer> deleteTask = () -> mockMvc.perform(delete("/api/events/" + event.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andReturn()
                .getResponse()
                .getStatus();
        Callable<Integer> bookTask = () -> mockMvc.perform(post("/api/events/" + event.getId() + "/book")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"tickets\":1}"))
                .andReturn()
                .getResponse()
                .getStatus();

        List<Future<Integer>> results = pool.invokeAll(List.of(deleteTask, bookTask));
        pool.shutdown();

        int deleteStatus = results.get(0).get();
        int bookStatus = results.get(1).get();

        // Neither operation may fail with 5xx; database remains consistent
        assertThat(deleteStatus).isIn(204, 409);
        assertThat(bookStatus).isIn(201, 404, 409);

        boolean eventExists = eventRepository.findById(event.getId()).isPresent();
        long bookingsCount = bookingRepository.countByEventId(event.getId());
        if (!eventExists) {
            assertThat(bookingsCount).isZero();
        }
    }
}
