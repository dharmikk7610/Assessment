package com.eventbooking.repository;

import com.eventbooking.entity.Event;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface EventRepository extends JpaRepository<Event, UUID>, JpaSpecificationExecutor<Event> {

    Optional<Event> findByEventCode(String eventCode);

    boolean existsByEventCode(String eventCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Event e where e.id = :id")
    Optional<Event> findWithLockById(@Param("id") UUID id);

    long countByEventDateTimeAfter(Instant now);

    long countByEventDateTimeLessThanEqual(Instant now);

    @Query("select coalesce(sum(e.availableSeats), 0) from Event e where e.eventDateTime > :now")
    long sumAvailableSeatsAfter(@Param("now") Instant now);
}
