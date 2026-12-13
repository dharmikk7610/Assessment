package com.eventbooking.exception;

import org.springframework.http.HttpStatus;

public class ConflictException extends AppException {
    public ConflictException(String message, String code) {
        super(HttpStatus.CONFLICT, code, message);
    }
}
