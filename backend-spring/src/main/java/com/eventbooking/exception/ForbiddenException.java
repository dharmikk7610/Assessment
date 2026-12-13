package com.eventbooking.exception;

import org.springframework.http.HttpStatus;

public class ForbiddenException extends AppException {
    public ForbiddenException(String message, String code) {
        super(HttpStatus.FORBIDDEN, code, message);
    }
}
