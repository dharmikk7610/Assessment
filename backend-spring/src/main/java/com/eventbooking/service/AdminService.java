package com.eventbooking.service;

import com.eventbooking.dto.request.AdminActivityLogsQuery;
import com.eventbooking.dto.request.AdminBookingsQuery;
import com.eventbooking.dto.request.AdminEventsQuery;
import com.eventbooking.dto.request.AdminUsersQuery;
import com.eventbooking.dto.response.AdminBookingDetailDto;
import com.eventbooking.dto.response.AdminBookingEventDetailDto;
import com.eventbooking.dto.response.AdminBookingItemDto;
import com.eventbooking.dto.response.AdminBookingUserDetailDto;
import com.eventbooking.dto.response.AdminBookingUserSummaryDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.BookingStatusDistributionDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.BookingsOverTimePointDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.ChartsDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.EventPopularityItemDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.RecentDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.RecentUserDto;
import com.eventbooking.dto.response.AdminDashboardStatsDto.SummaryDto;
import com.eventbooking.dto.response.AdminEventListItemDto;
import com.eventbooking.dto.response.AdminUserDetailDto;
import com.eventbooking.dto.response.AdminUserSummaryDto;
import com.eventbooking.dto.response.AuditActorDto;
import com.eventbooking.dto.response.AuditLogDto;
import com.eventbooking.dto.response.BookingDto;
import com.eventbooking.dto.response.BookingEventSummaryDto;
import com.eventbooking.dto.response.PaginatedResponse;
import com.eventbooking.dto.response.PaginationMeta;
import com.eventbooking.entity.AuditLog;
import com.eventbooking.entity.Booking;
import com.eventbooking.entity.BookingStatus;
import com.eventbooking.entity.Event;
import com.eventbooking.entity.User;
import com.eventbooking.exception.ResourceNotFoundException;
import com.eventbooking.mapper.BookingMapper;
import com.eventbooking.repository.AdminSpecification;
import com.eventbooking.repository.AuditLogRepository;
import com.eventbooking.repository.BookingRepository;
import com.eventbooking.repository.BookingRepository.EventStatsAggregate;
import com.eventbooking.repository.BookingRepository.StatusAggregate;
import com.eventbooking.repository.BookingRepository.UserBookingsCountAggregate;
import com.eventbooking.repository.BookingRepository.UserConfirmedStatsAggregate;
import com.eventbooking.repository.EventRepository;
import com.eventbooking.repository.UserRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AdminService {

    private static final long THIRTY_DAYS_SECONDS = 30L * 24 * 60 * 60;
    private static final DateTimeFormatter ISO_DATE = DateTimeFormatter.ISO_LOCAL_DATE.withZone(ZoneOffset.UTC);

    private final UserRepository userRepository;
    private final EventRepository eventRepository;
    private final BookingRepository bookingRepository;
    private final AuditLogRepository auditLogRepository;
    private final Clock clock;

    public AdminService(
            UserRepository userRepository,
            EventRepository eventRepository,
            BookingRepository bookingRepository,
            AuditLogRepository auditLogRepository,
            Clock clock) {
        this.userRepository = userRepository;
        this.eventRepository = eventRepository;
        this.bookingRepository = bookingRepository;
        this.auditLogRepository = auditLogRepository;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AdminDashboardStatsDto getDashboardStats() {
        Instant now = clock.instant();

        long totalUsers = userRepository.count();
        long totalEvents = eventRepository.count();
        long upcomingEvents = eventRepository.countByEventDateTimeAfter(now);
        long pastEvents = eventRepository.countByEventDateTimeLessThanEqual(now);
        long availableSeats = eventRepository.sumAvailableSeatsAfter(now);

        Map<BookingStatus, StatusAggregate> statusGroups = bookingRepository.summarizeByStatus().stream()
                .collect(Collectors.toMap(StatusAggregate::status, Function.identity()));

        StatusAggregate confirmedGroup = statusGroups.get(BookingStatus.CONFIRMED);
        StatusAggregate cancelledGroup = statusGroups.get(BookingStatus.CANCELLED);

        long confirmedBookings = confirmedGroup != null ? confirmedGroup.bookingCount() : 0L;
        long cancelledBookings = cancelledGroup != null ? cancelledGroup.bookingCount() : 0L;
        long totalBookings = confirmedBookings + cancelledBookings;
        long totalTicketsSold =
                confirmedGroup != null && confirmedGroup.ticketSum() != null ? confirmedGroup.ticketSum() : 0L;
        String bookingRevenue = toMoneyString(confirmedGroup != null ? confirmedGroup.revenueSum() : null);

        List<EventPopularityItemDto> eventPopularity = bookingRepository
                .findTopEventPopularity(PageRequest.of(0, 8))
                .stream()
                .map(pop -> new EventPopularityItemDto(
                        pop.eventId(),
                        pop.eventCode(),
                        pop.name(),
                        pop.venue(),
                        pop.totalSeats(),
                        pop.availableSeats(),
                        pop.ticketsSold() != null ? pop.ticketsSold() : 0L,
                        toMoneyString(pop.revenue())))
                .toList();

        List<BookingsOverTimePointDto> timeline = buildTimeline(
                bookingRepository.findSinceBookingDateTime(now.minusSeconds(THIRTY_DAYS_SECONDS)));

        List<RecentUserDto> recentUsers = userRepository.findTop5ByOrderByCreatedAtDescIdDesc().stream()
                .map(u -> new RecentUserDto(u.getId(), u.getName(), u.getEmail(), u.getRole(), u.getCreatedAt()))
                .toList();

        List<AdminBookingItemDto> recentBookings = bookingRepository
                .findTop5ByOrderByBookingDateTimeDescCreatedAtDescIdDesc()
                .stream()
                .map(AdminService::toAdminBookingItemDto)
                .toList();

        List<AuditLogDto> recentActivity = auditLogRepository
                .findAll(PageRequest.of(
                        0, 8, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))))
                .getContent()
                .stream()
                .map(AdminService::toAuditLogDto)
                .toList();

        return new AdminDashboardStatsDto(
                new SummaryDto(
                        totalUsers,
                        totalEvents,
                        upcomingEvents,
                        pastEvents,
                        totalBookings,
                        confirmedBookings,
                        cancelledBookings,
                        totalTicketsSold,
                        availableSeats,
                        bookingRevenue),
                new ChartsDto(
                        new BookingStatusDistributionDto(confirmedBookings, cancelledBookings),
                        eventPopularity,
                        timeline),
                new RecentDto(recentUsers, recentBookings, recentActivity));
    }

    @Transactional(readOnly = true)
    public PaginatedResponse<AdminEventListItemDto> listEvents(AdminEventsQuery query) {
        PageRequest pageable = PageRequest.of(
                query.getPage() - 1,
                query.getLimit(),
                Sort.by(Sort.Order.asc("eventDateTime"), Sort.Order.asc("id")));
        Page<Event> page = eventRepository.findAll(
                AdminSpecification.events(query, clock.instant()), pageable);

        List<UUID> eventIds = page.getContent().stream().map(Event::getId).toList();
        Map<UUID, EventStatsAggregate> statsByEventId = eventIds.isEmpty()
                ? Map.of()
                : bookingRepository.summarizeConfirmedByEventIds(eventIds).stream()
                        .collect(Collectors.toMap(EventStatsAggregate::eventId, Function.identity()));

        List<AdminEventListItemDto> items = page.getContent().stream()
                .map(event -> {
                    EventStatsAggregate stats = statsByEventId.get(event.getId());
                    return new AdminEventListItemDto(
                            event.getId(),
                            event.getEventCode(),
                            event.getName(),
                            event.getVenue(),
                            event.getCategory(),
                            event.getDescription(),
                            event.getEventDateTime(),
                            toMoneyString(event.getTicketPrice()),
                            event.getTotalSeats(),
                            event.getAvailableSeats(),
                            event.getCreatedAt(),
                            event.getUpdatedAt(),
                            stats != null ? stats.confirmedBookingsCount() : 0L,
                            stats != null && stats.ticketsSold() != null ? stats.ticketsSold() : 0L,
                            toMoneyString(stats != null ? stats.revenue() : null));
                })
                .toList();

        return new PaginatedResponse<>(items, PaginationMeta.from(page));
    }

    @Transactional(readOnly = true)
    public PaginatedResponse<AdminUserSummaryDto> listUsers(AdminUsersQuery query) {
        PageRequest pageable = PageRequest.of(
                query.getPage() - 1,
                query.getLimit(),
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.asc("id")));
        Page<User> page = userRepository.findAll(AdminSpecification.users(query), pageable);

        List<UUID> userIds = page.getContent().stream().map(User::getId).toList();
        Map<UUID, Long> bookingCountsByUser = userIds.isEmpty()
                ? Map.of()
                : bookingRepository.countBookingsByUserIds(userIds).stream()
                        .collect(Collectors.toMap(
                                UserBookingsCountAggregate::userId,
                                UserBookingsCountAggregate::totalBookings));

        List<AdminUserSummaryDto> items = page.getContent().stream()
                .map(u -> new AdminUserSummaryDto(
                        u.getId(),
                        u.getName(),
                        u.getEmail(),
                        u.getRole(),
                        u.getCreatedAt(),
                        u.getUpdatedAt(),
                        bookingCountsByUser.getOrDefault(u.getId(), 0L)))
                .toList();

        return new PaginatedResponse<>(items, PaginationMeta.from(page));
    }

    @Transactional(readOnly = true)
    public AdminUserDetailDto getUserById(UUID id) {
        User user = userRepository
                .findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("User not found", "USER_NOT_FOUND"));

        long totalBookings = bookingRepository.countBookingsByUserIds(List.of(id)).stream()
                .findFirst()
                .map(UserBookingsCountAggregate::totalBookings)
                .orElse(0L);
        UserConfirmedStatsAggregate confirmedStats = bookingRepository.summarizeConfirmedForUser(id);

        long confirmedCount = confirmedStats != null ? confirmedStats.confirmedBookingsCount() : 0L;
        String totalSpent = toMoneyString(confirmedStats != null ? confirmedStats.totalSpent() : null);

        return new AdminUserDetailDto(
                user.getId(),
                user.getName(),
                user.getEmail(),
                user.getRole(),
                user.getCreatedAt(),
                user.getUpdatedAt(),
                totalBookings,
                confirmedCount,
                totalSpent);
    }

    @Transactional(readOnly = true)
    public PaginatedResponse<BookingDto> getUserBookings(UUID userId, int page, int limit) {
        if (!userRepository.existsById(userId)) {
            throw new ResourceNotFoundException("User not found", "USER_NOT_FOUND");
        }
        Page<Booking> result = bookingRepository.findByUserIdOrderByBookingDateTimeDescIdDesc(
                userId, PageRequest.of(page - 1, limit));
        List<BookingDto> items = result.getContent().stream().map(BookingMapper::toDto).toList();
        return new PaginatedResponse<>(items, PaginationMeta.from(result));
    }

    @Transactional(readOnly = true)
    public PaginatedResponse<AdminBookingItemDto> listBookings(AdminBookingsQuery query) {
        PageRequest pageable = PageRequest.of(
                query.getPage() - 1,
                query.getLimit(),
                Sort.by(Sort.Order.desc("bookingDateTime"), Sort.Order.desc("id")));
        Page<Booking> page = bookingRepository.findAll(AdminSpecification.bookings(query), pageable);
        List<AdminBookingItemDto> items =
                page.getContent().stream().map(AdminService::toAdminBookingItemDto).toList();
        return new PaginatedResponse<>(items, PaginationMeta.from(page));
    }

    @Transactional(readOnly = true)
    public AdminBookingDetailDto getBookingById(UUID id) {
        Booking booking = bookingRepository
                .findDetailById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Booking not found", "BOOKING_NOT_FOUND"));
        User user = booking.getUser();
        Event event = booking.getEvent();
        return new AdminBookingDetailDto(
                booking.getId(),
                user.getId(),
                event.getId(),
                booking.getTickets(),
                toMoneyString(booking.getUnitPrice()),
                toMoneyString(booking.getTotalPrice()),
                booking.getBookingDateTime(),
                booking.getStatus(),
                booking.getCreatedAt(),
                booking.getUpdatedAt(),
                new AdminBookingUserDetailDto(user.getId(), user.getName(), user.getEmail(), user.getRole()),
                new AdminBookingEventDetailDto(
                        event.getId(),
                        event.getEventCode(),
                        event.getName(),
                        event.getVenue(),
                        event.getEventDateTime(),
                        toMoneyString(event.getTicketPrice())));
    }

    @Transactional(readOnly = true)
    public PaginatedResponse<AuditLogDto> listActivityLogs(AdminActivityLogsQuery query) {
        PageRequest pageable = PageRequest.of(
                query.getPage() - 1,
                query.getLimit(),
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        Page<AuditLog> page = auditLogRepository.findAll(AdminSpecification.auditLogs(query), pageable);
        List<AuditLogDto> items = page.getContent().stream().map(AdminService::toAuditLogDto).toList();
        return new PaginatedResponse<>(items, PaginationMeta.from(page));
    }

    private static List<BookingsOverTimePointDto> buildTimeline(List<BookingRepository.TimelineRow> rows) {
        Map<String, TimelineBucket> buckets = new TreeMap<>();
        for (BookingRepository.TimelineRow row : rows) {
            String dateKey = ISO_DATE.format(row.bookingDateTime());
            TimelineBucket bucket = buckets.computeIfAbsent(dateKey, k -> new TimelineBucket());
            if (row.status() == BookingStatus.CONFIRMED) {
                bucket.confirmedBookings++;
                bucket.tickets += row.tickets();
                bucket.revenue = bucket.revenue.add(row.totalPrice());
            } else {
                bucket.cancelledBookings++;
            }
        }
        return buckets.entrySet().stream()
                .map(entry -> new BookingsOverTimePointDto(
                        entry.getKey(),
                        entry.getValue().confirmedBookings,
                        entry.getValue().cancelledBookings,
                        entry.getValue().tickets,
                        toMoneyString(entry.getValue().revenue)))
                .toList();
    }

    private static AdminBookingItemDto toAdminBookingItemDto(Booking booking) {
        User user = booking.getUser();
        Event event = booking.getEvent();
        return new AdminBookingItemDto(
                booking.getId(),
                user.getId(),
                event.getId(),
                booking.getTickets(),
                toMoneyString(booking.getUnitPrice()),
                toMoneyString(booking.getTotalPrice()),
                booking.getBookingDateTime(),
                booking.getStatus(),
                booking.getCreatedAt(),
                booking.getUpdatedAt(),
                new AdminBookingUserSummaryDto(user.getId(), user.getName(), user.getEmail()),
                new BookingEventSummaryDto(
                        event.getId(),
                        event.getEventCode(),
                        event.getName(),
                        event.getVenue(),
                        event.getEventDateTime()));
    }

    private static AuditLogDto toAuditLogDto(AuditLog log) {
        User actor = log.getActor();
        AuditActorDto actorDto =
                actor == null ? null : new AuditActorDto(actor.getId(), actor.getName(), actor.getEmail());
        return new AuditLogDto(
                log.getId(),
                actor != null ? actor.getId() : null,
                log.getActorEmail(),
                log.getAction(),
                log.getEntityType(),
                log.getEntityId(),
                log.getMetadata(),
                log.getIpAddress(),
                log.getCreatedAt(),
                actorDto);
    }

    private static String toMoneyString(BigDecimal amount) {
        BigDecimal safe = amount == null ? BigDecimal.ZERO : amount;
        return safe.setScale(2, RoundingMode.HALF_UP).toPlainString();
    }

    private static final class TimelineBucket {
        long confirmedBookings = 0;
        long cancelledBookings = 0;
        long tickets = 0;
        BigDecimal revenue = BigDecimal.ZERO;
    }
}
