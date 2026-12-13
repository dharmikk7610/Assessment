package com.eventbooking.repository;

import com.eventbooking.entity.Booking;
import com.eventbooking.entity.BookingStatus;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BookingRepository
        extends JpaRepository<Booking, UUID>, JpaSpecificationExecutor<Booking> {

    record StatusAggregate(
            BookingStatus status, long bookingCount, Long ticketSum, BigDecimal revenueSum) {}

    record EventPopularityAggregate(
            UUID eventId,
            String eventCode,
            String name,
            String venue,
            Integer totalSeats,
            Integer availableSeats,
            Long ticketsSold,
            BigDecimal revenue) {}

    record EventStatsAggregate(
            UUID eventId, long confirmedBookingsCount, Long ticketsSold, BigDecimal revenue) {}

    record UserBookingsCountAggregate(UUID userId, long totalBookings) {}

    record UserConfirmedStatsAggregate(long confirmedBookingsCount, BigDecimal totalSpent) {}

    record TimelineRow(Instant bookingDateTime, BookingStatus status, Integer tickets, BigDecimal totalPrice) {}

    long countByEventId(UUID eventId);

    @EntityGraph(attributePaths = {"event"})
    Page<Booking> findByUserIdOrderByBookingDateTimeDescIdDesc(UUID userId, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select b from Booking b join fetch b.event join fetch b.user where b.id = :id")
    Optional<Booking> findWithLockById(@Param("id") UUID id);

    @EntityGraph(attributePaths = {"user", "event"})
    @Query("select b from Booking b where b.id = :id")
    Optional<Booking> findDetailById(@Param("id") UUID id);

    @Override
    @EntityGraph(attributePaths = {"user", "event"})
    Page<Booking> findAll(Specification<Booking> spec, Pageable pageable);

    @EntityGraph(attributePaths = {"user", "event"})
    List<Booking> findTop5ByOrderByBookingDateTimeDescCreatedAtDescIdDesc();

    @Query("""
            select new com.eventbooking.repository.BookingRepository$StatusAggregate(
                b.status, count(b), sum(b.tickets), sum(b.totalPrice)
            )
            from Booking b
            group by b.status
            """)
    List<StatusAggregate> summarizeByStatus();

    @Query("""
            select new com.eventbooking.repository.BookingRepository$EventPopularityAggregate(
                e.id, e.eventCode, e.name, e.venue, e.totalSeats, e.availableSeats,
                sum(b.tickets), sum(b.totalPrice)
            )
            from Booking b
            join b.event e
            where b.status = com.eventbooking.entity.BookingStatus.CONFIRMED
            group by e.id, e.eventCode, e.name, e.venue, e.totalSeats, e.availableSeats
            order by sum(b.tickets) desc, e.id asc
            """)
    List<EventPopularityAggregate> findTopEventPopularity(Pageable pageable);

    @Query("""
            select new com.eventbooking.repository.BookingRepository$TimelineRow(
                b.bookingDateTime, b.status, b.tickets, b.totalPrice
            )
            from Booking b
            where b.bookingDateTime >= :since
            order by b.bookingDateTime asc
            """)
    List<TimelineRow> findSinceBookingDateTime(@Param("since") Instant since);

    @Query("""
            select new com.eventbooking.repository.BookingRepository$EventStatsAggregate(
                b.event.id, count(b), sum(b.tickets), sum(b.totalPrice)
            )
            from Booking b
            where b.event.id in :eventIds and b.status = com.eventbooking.entity.BookingStatus.CONFIRMED
            group by b.event.id
            """)
    List<EventStatsAggregate> summarizeConfirmedByEventIds(@Param("eventIds") List<UUID> eventIds);

    @Query("""
            select new com.eventbooking.repository.BookingRepository$UserBookingsCountAggregate(
                b.user.id, count(b)
            )
            from Booking b
            where b.user.id in :userIds
            group by b.user.id
            """)
    List<UserBookingsCountAggregate> countBookingsByUserIds(@Param("userIds") List<UUID> userIds);

    @Query("""
            select new com.eventbooking.repository.BookingRepository$UserConfirmedStatsAggregate(
                count(b), sum(b.totalPrice)
            )
            from Booking b
            where b.user.id = :userId and b.status = com.eventbooking.entity.BookingStatus.CONFIRMED
            """)
    UserConfirmedStatsAggregate summarizeConfirmedForUser(@Param("userId") UUID userId);
}
