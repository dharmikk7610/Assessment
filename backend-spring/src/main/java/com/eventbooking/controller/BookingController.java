package com.eventbooking.controller;

import com.eventbooking.dto.request.BookTicketsRequest;
import com.eventbooking.dto.response.BookingDto;
import com.eventbooking.dto.response.BookingResponse;
import com.eventbooking.dto.response.PaginatedResponse;
import com.eventbooking.exception.UnauthorizedException;
import com.eventbooking.security.AuthenticatedUser;
import com.eventbooking.service.BookingService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
@Validated
public class BookingController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @PostMapping("/events/{id}/book")
    public ResponseEntity<BookingResponse> bookTickets(
            @PathVariable UUID id,
            @Valid @RequestBody BookTicketsRequest request,
            @AuthenticationPrincipal AuthenticatedUser principal,
            HttpServletRequest httpRequest) {
        UUID userId = requireUserId(principal);
        BookingDto booking = bookingService.book(userId, id, request, httpRequest.getRemoteAddr());
        return ResponseEntity.status(HttpStatus.CREATED).body(new BookingResponse(booking));
    }

    @GetMapping("/bookings/me")
    public ResponseEntity<PaginatedResponse<BookingDto>> getMyBookings(
            @AuthenticationPrincipal AuthenticatedUser principal,
            @RequestParam(defaultValue = "1") @Min(value = 1, message = "page must be at least 1") int page,
            @RequestParam(defaultValue = "10")
                    @Min(value = 1, message = "limit must be at least 1")
                    @Max(value = 50, message = "limit must be at most 50")
                    int limit) {
        return ResponseEntity.ok(bookingService.listForUser(requireUserId(principal), page, limit));
    }

    @PostMapping("/bookings/{id}/cancel")
    public ResponseEntity<BookingResponse> cancelBooking(
            @PathVariable UUID id,
            @AuthenticationPrincipal AuthenticatedUser principal,
            HttpServletRequest httpRequest) {
        BookingDto booking = bookingService.cancel(requireUserId(principal), id, httpRequest.getRemoteAddr());
        return ResponseEntity.ok(new BookingResponse(booking));
    }

    private static UUID requireUserId(AuthenticatedUser principal) {
        if (principal == null) {
            throw new UnauthorizedException("Authentication is required", "UNAUTHORIZED");
        }
        return principal.id();
    }
}
