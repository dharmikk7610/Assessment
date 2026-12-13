package com.eventbooking.exception;

import java.util.List;
import org.springframework.http.HttpStatus;

public class ValidationException extends AppException {

    public ValidationException(List<FieldIssue> details, String message) {
        super(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", message, details);
    }

    public ValidationException(String field, String message) {
        this(List.of(new FieldIssue(field, message)), "Request validation failed");
    }
}
