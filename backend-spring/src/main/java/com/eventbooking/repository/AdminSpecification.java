package com.eventbooking.repository;

import com.eventbooking.dto.request.AdminActivityLogsQuery;
import com.eventbooking.dto.request.AdminBookingsQuery;
import com.eventbooking.dto.request.AdminEventsQuery;
import com.eventbooking.dto.request.AdminUsersQuery;
import com.eventbooking.entity.AuditLog;
import com.eventbooking.entity.Booking;
import com.eventbooking.entity.Event;
import com.eventbooking.entity.User;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.springframework.data.jpa.domain.Specification;

public final class AdminSpecification {

    private AdminSpecification() {}

    public static Specification<Event> events(AdminEventsQuery query, Instant now) {
        return (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            switch (query.getStatus()) {
                case "upcoming" -> predicates.add(cb.greaterThan(root.get("eventDateTime"), now));
                case "past" -> predicates.add(cb.lessThanOrEqualTo(root.get("eventDateTime"), now));
                case "sold_out" -> predicates.add(cb.equal(root.get("availableSeats"), 0));
                default -> {
                    // "all" adds no status filter
                }
            }

            if (query.getCategory() != null) {
                predicates.add(cb.equal(
                        cb.lower(root.get("category")), query.getCategory().toLowerCase(Locale.ROOT)));
            }
            if (query.getQ() != null) {
                String pattern = LikePatternHelper.contains(query.getQ());
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), pattern, LikePatternHelper.ESCAPE_CHAR),
                        cb.like(cb.lower(root.get("eventCode")), pattern, LikePatternHelper.ESCAPE_CHAR)));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    public static Specification<User> users(AdminUsersQuery query) {
        return (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (query.getRole() != null) {
                predicates.add(cb.equal(root.get("role"), query.getRole()));
            }
            if (query.getQ() != null) {
                String pattern = LikePatternHelper.contains(query.getQ());
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("name")), pattern, LikePatternHelper.ESCAPE_CHAR),
                        cb.like(cb.lower(root.get("email")), pattern, LikePatternHelper.ESCAPE_CHAR)));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    public static Specification<Booking> bookings(AdminBookingsQuery query) {
        return (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (query.getStatus() != null) {
                predicates.add(cb.equal(root.get("status"), query.getStatus()));
            }
            if (query.getEventId() != null) {
                predicates.add(cb.equal(root.get("event").get("id"), query.getEventId()));
            }
            if (query.getFrom() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("bookingDateTime"), query.getFrom()));
            }
            if (query.getTo() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("bookingDateTime"), query.getTo()));
            }
            if (query.getQ() != null) {
                List<Predicate> searchOr = new ArrayList<>();
                try {
                    UUID bookingUuid = UUID.fromString(query.getQ());
                    searchOr.add(cb.equal(root.get("id"), bookingUuid));
                } catch (IllegalArgumentException ignored) {
                    // Not a UUID literal; fall through to text matching
                }
                String pattern = LikePatternHelper.contains(query.getQ());
                searchOr.add(cb.like(
                        cb.lower(root.get("user").get("name")), pattern, LikePatternHelper.ESCAPE_CHAR));
                searchOr.add(cb.like(
                        cb.lower(root.get("user").get("email")), pattern, LikePatternHelper.ESCAPE_CHAR));
                searchOr.add(cb.like(
                        cb.lower(root.get("event").get("name")), pattern, LikePatternHelper.ESCAPE_CHAR));
                searchOr.add(cb.like(
                        cb.lower(root.get("event").get("eventCode")), pattern, LikePatternHelper.ESCAPE_CHAR));
                predicates.add(cb.or(searchOr.toArray(Predicate[]::new)));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    public static Specification<AuditLog> auditLogs(AdminActivityLogsQuery query) {
        return (root, cq, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (query.getAction() != null) {
                predicates.add(cb.equal(root.get("action"), query.getAction()));
            }
            if (query.getEntityType() != null) {
                predicates.add(cb.equal(root.get("entityType"), query.getEntityType()));
            }
            if (query.getActorId() != null) {
                predicates.add(cb.equal(root.get("actor").get("id"), query.getActorId()));
            }
            if (query.getFrom() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("createdAt"), query.getFrom()));
            }
            if (query.getTo() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("createdAt"), query.getTo()));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
