package com.eventbooking.integration;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.eventbooking.TestcontainersConfiguration;
import com.eventbooking.entity.Booking;
import com.eventbooking.entity.BookingStatus;
import com.eventbooking.entity.Event;
import com.eventbooking.entity.Role;
import com.eventbooking.entity.User;
import com.eventbooking.repository.BookingRepository;
import com.eventbooking.repository.EventRepository;
import com.eventbooking.repository.UserRepository;
import com.eventbooking.security.JwtService;
import java.math.BigDecimal;
import java.time.Instant;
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
class AdminIntegrationTest {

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

    private User admin;
    private User customer;
    private String adminToken;
    private String userToken;
    private Event upcomingEvent;
    private Booking confirmedBooking;

    @BeforeEach
    void setUp() {
        jdbcTemplate.execute("TRUNCATE TABLE audit_logs, bookings, events, users CASCADE");
        admin = userRepository.save(
                new User("Admin User", "admin@example.com", passwordEncoder.encode("AdminPass1"), Role.ADMIN));
        customer = userRepository.save(
                new User("Customer One", "cust@example.com", passwordEncoder.encode("UserPass1"), Role.USER));

        adminToken = jwtService.generateToken(admin.getId(), Role.ADMIN);
        userToken = jwtService.generateToken(customer.getId(), Role.USER);

        upcomingEvent = eventRepository.save(new Event(
                "UP-01",
                "Upcoming Gala",
                "Grand Hall",
                "Gala",
                "Annual gala",
                Instant.now().plusSeconds(86_400),
                new BigDecimal("120.00"),
                100,
                97));

        // Past sold-out event should count in pastEvents, not in upcoming availableSeats
        eventRepository.save(new Event(
                "PAST-01",
                "Sold Out Old",
                "Club",
                "Music",
                "Past",
                Instant.now().minusSeconds(86_400),
                new BigDecimal("50.00"),
                20,
                0));

        // Snapshot unitPrice was 100.00 when customer booked, even though event price is now 120.00
        confirmedBooking = bookingRepository.save(new Booking(
                customer,
                upcomingEvent,
                3,
                new BigDecimal("100.00"),
                new BigDecimal("300.00"),
                Instant.now().minusSeconds(3600),
                BookingStatus.CONFIRMED));

        // Cancelled booking must NOT be included in revenue
        bookingRepository.save(new Booking(
                customer,
                upcomingEvent,
                2,
                new BigDecimal("100.00"),
                new BigDecimal("200.00"),
                Instant.now().minusSeconds(1800),
                BookingStatus.CANCELLED));
    }

    @Test
    void servesAccurateAdminMetricsEventsUsersBookingsAndLogsWithoutSensitiveData() throws Exception {
        // Trigger a real login audit event first
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"cust@example.com\",\"password\":\"UserPass1\"}"))
                .andExpect(status().isOk());

        // Normal user blocked from admin routes
        mockMvc.perform(get("/api/admin/dashboard/stats")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + userToken))
                .andExpect(status().isForbidden());

        // Dashboard stats uses confirmed snapshot revenue (300.00) and upcoming seats (97)
        mockMvc.perform(get("/api/admin/dashboard/stats")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.summary.totalUsers").value(2))
                .andExpect(jsonPath("$.summary.totalEvents").value(2))
                .andExpect(jsonPath("$.summary.upcomingEvents").value(1))
                .andExpect(jsonPath("$.summary.pastEvents").value(1))
                .andExpect(jsonPath("$.summary.totalBookings").value(2))
                .andExpect(jsonPath("$.summary.confirmedBookings").value(1))
                .andExpect(jsonPath("$.summary.cancelledBookings").value(1))
                .andExpect(jsonPath("$.summary.totalTicketsSold").value(3))
                .andExpect(jsonPath("$.summary.availableSeats").value(97))
                .andExpect(jsonPath("$.summary.bookingRevenue").value("300.00"))
                .andExpect(jsonPath("$.charts.eventPopularity[0].eventCode").value("UP-01"));

        // Admin events with sold_out filter & stats
        mockMvc.perform(get("/api/admin/events")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .param("status", "sold_out"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.total").value(1))
                .andExpect(jsonPath("$.data[0].eventCode").value("PAST-01"));

        mockMvc.perform(get("/api/admin/events")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .param("q", "UP-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].ticketsSold").value(3))
                .andExpect(jsonPath("$.data[0].bookingRevenue").value("300.00"));

        // Admin users listing & detail without exposing password hashes
        mockMvc.perform(get("/api/admin/users")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .param("role", "USER"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].email").value("cust@example.com"))
                .andExpect(jsonPath("$.data[0].bookingsCount").value(2))
                .andExpect(content().string(not(containsString("password"))));

        mockMvc.perform(get("/api/admin/users/" + customer.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.confirmedBookingsCount").value(1))
                .andExpect(jsonPath("$.user.totalSpent").value("300.00"));

        mockMvc.perform(get("/api/admin/users/" + customer.getId() + "/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.total").value(2));

        // Admin bookings search by UUID & booking detail
        mockMvc.perform(get("/api/admin/bookings")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .param("q", confirmedBooking.getId().toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.total").value(1))
                .andExpect(jsonPath("$.data[0].unitPrice").value("100.00"));

        mockMvc.perform(get("/api/admin/bookings/" + confirmedBooking.getId())
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.booking.event.ticketPrice").value("120.00"))
                .andExpect(jsonPath("$.booking.unitPrice").value("100.00"));

        // Activity logs filtered by action
        mockMvc.perform(get("/api/admin/activity-logs")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + adminToken)
                        .param("action", "LOGIN_SUCCESS")
                        .param("actorId", customer.getId().toString()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.pagination.total").value(1))
                .andExpect(jsonPath("$.data[0].actor.email").value("cust@example.com"));
    }
}
