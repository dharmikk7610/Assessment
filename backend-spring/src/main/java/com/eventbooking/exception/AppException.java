package com.eventbooking.exception;

import java.util.List;
import org.springframework.http.HttpStatus;

public abstract class AppException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final List<FieldIssue> details;

    protected AppException(HttpStatus status, String code, String message) {
        this(status, code, message, null);
    }

    protected AppException(HttpStatus status, String code, String message, List<FieldIssue> details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details;
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public List<FieldIssue> getDetails() {
        return details;
    }
}
