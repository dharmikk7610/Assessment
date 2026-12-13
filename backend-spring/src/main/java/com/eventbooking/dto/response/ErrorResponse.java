package com.eventbooking.dto.response;

import com.eventbooking.exception.FieldIssue;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

public record ErrorResponse(ErrorBody error) {

    public static ErrorResponse of(String code, String message) {
        return new ErrorResponse(new ErrorBody(code, message, null));
    }

    public static ErrorResponse of(String code, String message, List<FieldIssue> details) {
        return new ErrorResponse(new ErrorBody(code, message, details));
    }

    public record ErrorBody(
            String code,
            String message,
            @JsonInclude(JsonInclude.Include.NON_NULL) List<FieldIssue> details) {}
}
