package com.eventbooking.exception;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.eventbooking.dto.response.ErrorResponse;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import jakarta.validation.Path;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.mockito.Mockito;
import org.springframework.dao.CannotAcquireLockException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void mapsLockFailureDataIntegrityInvalidJsonAndAccessDeniedWithoutLeakingInternals() {
        ResponseEntity<ErrorResponse> lockResp =
                handler.handleLockFailure(new CannotAcquireLockException("deadlock detail"));
        assertThat(lockResp.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(lockResp.getBody().error().code()).isEqualTo("RESOURCE_BUSY");

        ResponseEntity<ErrorResponse> dbResp =
                handler.handleDataIntegrity(new DataIntegrityViolationException("sql constraint leak"));
        assertThat(dbResp.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(dbResp.getBody().error().code()).isEqualTo("CONFLICT");

        ResponseEntity<ErrorResponse> jsonResp =
                handler.handleInvalidJson(new HttpMessageNotReadableException("bad", mock(HttpInputMessage.class)));
        assertThat(jsonResp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(jsonResp.getBody().error().code()).isEqualTo("INVALID_JSON");

        ResponseEntity<ErrorResponse> deniedResp =
                handler.handleAccessDenied(new AccessDeniedException("denied"));
        assertThat(deniedResp.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);

        ResponseEntity<ErrorResponse> notFoundResp =
                handler.handleNotFound(new NoResourceFoundException(HttpMethod.GET, "/missing"));
        assertThat(notFoundResp.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(notFoundResp.getBody().error().code()).isEqualTo("ROUTE_NOT_FOUND");

        ResponseEntity<ErrorResponse> unexpectedResp =
                handler.handleUnexpected(new RuntimeException("secret stack detail"));
        assertThat(unexpectedResp.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(unexpectedResp.getBody().error().message()).doesNotContain("secret stack detail");
    }

    @Test
    @SuppressWarnings("unchecked")
    void extractsLeafParameterNameFromConstraintViolationPath() {
        ConstraintViolation<Object> violation = mock(ConstraintViolation.class);
        Path path = mock(Path.class);
        Mockito.when(path.toString()).thenReturn("getMyBookings.page");
        Mockito.when(violation.getPropertyPath()).thenReturn(path);
        Mockito.when(violation.getMessage()).thenReturn("page must be at least 1");

        ResponseEntity<ErrorResponse> resp =
                handler.handleConstraintViolation(new ConstraintViolationException(Set.of(violation)));

        assertThat(resp.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(resp.getBody().error().details()).containsExactly(
                new FieldIssue("page", "page must be at least 1"));
    }
}
