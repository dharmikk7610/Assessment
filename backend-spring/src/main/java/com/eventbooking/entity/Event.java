package com.eventbooking.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "events")
public class Event {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "event_code", nullable = false, unique = true, length = 30)
    private String eventCode;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(nullable = false, length = 150)
    private String venue;

    @Column(nullable = false, length = 50)
    private String category;

    @Column(nullable = false, columnDefinition = "text")
    private String description;

    @Column(name = "event_date_time", nullable = false)
    private Instant eventDateTime;

    @Column(name = "ticket_price", nullable = false, precision = 10, scale = 2)
    private BigDecimal ticketPrice;

    @Column(name = "total_seats", nullable = false)
    private Integer totalSeats;

    @Column(name = "available_seats", nullable = false)
    private Integer availableSeats;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Event() {}

    public Event(
            String eventCode,
            String name,
            String venue,
            String category,
            String description,
            Instant eventDateTime,
            BigDecimal ticketPrice,
            Integer totalSeats,
            Integer availableSeats) {
        this.eventCode = eventCode;
        this.name = name;
        this.venue = venue;
        this.category = category;
        this.description = description;
        this.eventDateTime = eventDateTime;
        this.ticketPrice = ticketPrice;
        this.totalSeats = totalSeats;
        this.availableSeats = availableSeats;
    }

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }

    public UUID getId() {
        return id;
    }

    public String getEventCode() {
        return eventCode;
    }

    public void setEventCode(String eventCode) {
        this.eventCode = eventCode;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getVenue() {
        return venue;
    }

    public void setVenue(String venue) {
        this.venue = venue;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public Instant getEventDateTime() {
        return eventDateTime;
    }

    public void setEventDateTime(Instant eventDateTime) {
        this.eventDateTime = eventDateTime;
    }

    public BigDecimal getTicketPrice() {
        return ticketPrice;
    }

    public void setTicketPrice(BigDecimal ticketPrice) {
        this.ticketPrice = ticketPrice;
    }

    public Integer getTotalSeats() {
        return totalSeats;
    }

    public Integer getAvailableSeats() {
        return availableSeats;
    }

    public void addSeats(int seats) {
        if (seats <= 0) {
            throw new IllegalArgumentException("Added seats must be positive");
        }
        this.totalSeats += seats;
        this.availableSeats += seats;
    }

    public void reserveSeats(int tickets) {
        if (tickets <= 0) {
            throw new IllegalArgumentException("Tickets must be positive");
        }
        if (this.availableSeats < tickets) {
            throw new IllegalStateException("Insufficient seats available");
        }
        this.availableSeats -= tickets;
    }

    public void releaseSeats(int tickets) {
        if (tickets <= 0) {
            throw new IllegalArgumentException("Tickets must be positive");
        }
        if (this.availableSeats + tickets > this.totalSeats) {
            throw new IllegalStateException("Available seats cannot exceed total seats");
        }
        this.availableSeats += tickets;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
