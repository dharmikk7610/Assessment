package com.eventbooking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

import com.eventbooking.dto.response.AdminDashboardStatsDto;
import com.eventbooking.entity.BookingStatus;
import com.eventbooking.exception.ResourceNotFoundException;
import com.eventbooking.repository.AuditLogRepository;
import com.eventbooking.repository.BookingRepository;
import com.eventbooking.repository.EventRepository;
import com.eventbooking.repository.UserRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;

@ExtendWith(MockitoExtension.class)
class AdminServiceTest {

    private static final Instant NOW = Instant.parse("2030-01-31T12:00:00Z");

    @Mock
    private UserRepository userRepository;

    @Mock
    private EventRepository eventRepository;

    @Mock
    private BookingRepository bookingRepository;

    @Mock
    private AuditLogRepository auditLogRepository;

    private AdminService adminService;

    @BeforeEach
    void setUp() {
        adminService = new AdminService(
                userRepository,
                eventRepository,
                bookingRepository,
                auditLogRepository,
                Clock.fixed(NOW, ZoneOffset.UTC));
    }

    @Test
    void computesDashboardSummaryAndExcludesCancelledFromRevenue() {
        when(userRepository.count()).thenReturn(4L);
        when(eventRepository.count()).thenReturn(3L);
        when(eventRepository.countByEventDateTimeAfter(NOW)).thenReturn(2L);
        when(eventRepository.countByEventDateTimeLessThanEqual(NOW)).thenReturn(1L);
        when(eventRepository.sumAvailableSeatsAfter(NOW)).thenReturn(150L);

        when(bookingRepository.summarizeByStatus())
                .thenReturn(List.of(
                        new BookingRepository.StatusAggregate(
                                BookingStatus.CONFIRMED, 3L, 5L, new BigDecimal("499.50")),
                        new BookingRepository.StatusAggregate(
                                BookingStatus.CANCELLED, 2L, 4L, new BigDecimal("800.00"))));
        when(bookingRepository.findTopEventPopularity(any(Pageable.class))).thenReturn(List.of());
        when(bookingRepository.findSinceBookingDateTime(any(Instant.class))).thenReturn(List.of());
        when(userRepository.findTop5ByOrderByCreatedAtDescIdDesc()).thenReturn(List.of());
        when(bookingRepository.findTop5ByOrderByBookingDateTimeDescCreatedAtDescIdDesc()).thenReturn(List.of());
        when(auditLogRepository.findAll(any(Pageable.class))).thenReturn(Page.empty());

        AdminDashboardStatsDto stats = adminService.getDashboardStats();

        assertThat(stats.summary().totalUsers()).isEqualTo(4);
        assertThat(stats.summary().upcomingEvents()).isEqualTo(2);
        assertThat(stats.summary().pastEvents()).isEqualTo(1);
        assertThat(stats.summary().totalBookings()).isEqualTo(5);
        assertThat(stats.summary().confirmedBookings()).isEqualTo(3);
        assertThat(stats.summary().cancelledBookings()).isEqualTo(2);
        assertThat(stats.summary().totalTicketsSold()).isEqualTo(5);
        assertThat(stats.summary().availableSeats()).isEqualTo(150);
        assertThat(stats.summary().bookingRevenue()).isEqualTo("499.50");
    }

    @Test
    void throwsNotFoundForMissingAdminUserOrBookingLookups() {
        UUID missingId = UUID.randomUUID();
        when(userRepository.findById(missingId)).thenReturn(Optional.empty());
        when(userRepository.existsById(missingId)).thenReturn(false);
        when(bookingRepository.findDetailById(missingId)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> adminService.getUserById(missingId))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> adminService.getUserBookings(missingId, 1, 10))
                .isInstanceOf(ResourceNotFoundException.class);
        assertThatThrownBy(() -> adminService.getBookingById(missingId))
                .isInstanceOf(ResourceNotFoundException.class);
    }
}
