package com.eventbooking.repository;

import com.eventbooking.dto.request.EventSearchQuery;
import com.eventbooking.entity.Event;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.springframework.data.jpa.domain.Specification;

public final class EventSpecification {

    private EventSpecification() {}

    public static Specification<Event> fromQuery(EventSearchQuery query, Instant now) {
        return (root, criteriaQuery, cb) -> {
            List<Predicate> predicates = new ArrayList<>();

            if (!query.isIncludePast()) {
                predicates.add(cb.greaterThan(root.get("eventDateTime"), now));
            }
            if (query.getName() != null) {
                predicates.add(cb.like(
                        cb.lower(root.get("name")),
                        LikePatternHelper.contains(query.getName()),
                        LikePatternHelper.ESCAPE_CHAR));
            }
            if (query.getVenue() != null) {
                predicates.add(cb.like(
                        cb.lower(root.get("venue")),
                        LikePatternHelper.contains(query.getVenue()),
                        LikePatternHelper.ESCAPE_CHAR));
            }
            if (query.getCategory() != null) {
                predicates.add(cb.like(
                        cb.lower(root.get("category")),
                        LikePatternHelper.contains(query.getCategory()),
                        LikePatternHelper.ESCAPE_CHAR));
            }
            if (query.getFrom() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("eventDateTime"), query.getFrom()));
            }
            if (query.getTo() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("eventDateTime"), query.getTo()));
            }
            if (query.getMinPrice() != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("ticketPrice"), query.getMinPrice()));
            }
            if (query.getMaxPrice() != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("ticketPrice"), query.getMaxPrice()));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }
}
