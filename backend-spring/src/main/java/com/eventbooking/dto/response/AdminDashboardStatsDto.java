package com.eventbooking.dto.response;

import com.eventbooking.entity.Role;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record AdminDashboardStatsDto(
        SummaryDto summary, ChartsDto charts, RecentDto recent) {

    public record SummaryDto(
            long totalUsers,
            long totalEvents,
            long upcomingEvents,
            long pastEvents,
            long totalBookings,
            long confirmedBookings,
            long cancelledBookings,
            long totalTicketsSold,
            long availableSeats,
            String bookingRevenue) {}

    public record BookingStatusDistributionDto(long confirmed, long cancelled) {}

    public record EventPopularityItemDto(
            UUID eventId,
            String eventCode,
            String name,
            String venue,
            int totalSeats,
            int availableSeats,
            long ticketsSold,
            String revenue) {}

    public record BookingsOverTimePointDto(
            String date,
            long confirmedBookings,
            long cancelledBookings,
            long tickets,
            String revenue) {}

    public record ChartsDto(
            BookingStatusDistributionDto bookingStatusDistribution,
            List<EventPopularityItemDto> eventPopularity,
            List<BookingsOverTimePointDto> bookingsOverTime) {}

    public record RecentUserDto(
            UUID id, String name, String email, Role role, Instant createdAt) {}

    public record RecentDto(
            List<RecentUserDto> users,
            List<AdminBookingItemDto> bookings,
            List<AuditLogDto> activity) {}
}
