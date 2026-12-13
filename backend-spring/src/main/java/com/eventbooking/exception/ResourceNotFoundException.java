package com.eventbooking.exception;

import org.springframework.http.HttpStatus;

public class ResourceNotFoundException extends AppException {
    public ResourceNotFoundException(String message, String code) {
        super(HttpStatus.NOT_FOUND, code, message);
    }
}
