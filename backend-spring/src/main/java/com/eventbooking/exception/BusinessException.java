package com.eventbooking.exception;

import org.springframework.http.HttpStatus;

public class BusinessException extends AppException {
    public BusinessException(String message, String code) {
        super(HttpStatus.CONFLICT, code, message);
    }
}
