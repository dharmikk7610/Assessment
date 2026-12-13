package com.eventbooking.exception;

public class InsufficientSeatsException extends BusinessException {
    public InsufficientSeatsException(int availableSeats) {
        super("Only " + availableSeats + " seat(s) available", "INSUFFICIENT_SEATS");
    }
}
