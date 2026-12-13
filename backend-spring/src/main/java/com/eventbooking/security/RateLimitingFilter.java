package com.eventbooking.security;

import com.eventbooking.dto.response.ErrorResponse;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

public class RateLimitingFilter extends OncePerRequestFilter {

    private static final int MAX_TRACKED_KEYS = 4096;

    private final boolean enabled;
    private final int authMaxRequests;
    private final int mutationMaxRequests;
    private final Duration window;
    private final ObjectMapper objectMapper;
    private final Clock clock;
    private final Map<String, WindowCounter> counters = new ConcurrentHashMap<>();

    public RateLimitingFilter(
            boolean enabled,
            int authMaxRequests,
            int mutationMaxRequests,
            Duration window,
            ObjectMapper objectMapper,
            Clock clock) {
        this.enabled = enabled;
        this.authMaxRequests = Math.max(1, authMaxRequests);
        this.mutationMaxRequests = Math.max(1, mutationMaxRequests);
        this.window = window;
        this.objectMapper = objectMapper;
        this.clock = clock;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        if (!enabled) {
            filterChain.doFilter(request, response);
            return;
        }

        BucketSpec bucket = resolveBucket(request.getMethod(), request.getRequestURI());
        if (bucket == null) {
            filterChain.doFilter(request, response);
            return;
        }

        Instant now = clock.instant();
        if (counters.size() >= MAX_TRACKED_KEYS) {
            evictExpired(now);
        }

        String clientIp = request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
        String key = bucket.name() + ":" + clientIp;
        if (counters.size() >= MAX_TRACKED_KEYS && !counters.containsKey(key)) {
            filterChain.doFilter(request, response);
            return;
        }
        AttemptResult result = counters
                .compute(key, (k, existing) -> advanceCounter(existing, now))
                .recordAttempt(now, window, bucket.limit());

        if (!result.allowed()) {
            long retryAfterSeconds = Math.max(1L, result.retryAfterSeconds());
            response.setStatus(429);
            response.setHeader("Retry-After", Long.toString(retryAfterSeconds));
            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
            objectMapper.writeValue(
                    response.getWriter(),
                    ErrorResponse.of(
                            "RATE_LIMIT_EXCEEDED",
                            "Too many requests. Please try again later."));
            return;
        }

        filterChain.doFilter(request, response);
    }

    private BucketSpec resolveBucket(String method, String uri) {
        if (!"POST".equalsIgnoreCase(method) || uri == null) {
            return null;
        }
        String normalizedUri = uri.length() > 1 && uri.endsWith("/") ? uri.substring(0, uri.length() - 1) : uri;
        if ("/api/auth/login".equals(normalizedUri) || "/api/auth/register".equals(normalizedUri)) {
            return new BucketSpec("auth", authMaxRequests);
        }
        if (normalizedUri.startsWith("/api/events/") && normalizedUri.endsWith("/book")) {
            return new BucketSpec("booking_mutation", mutationMaxRequests);
        }
        if (normalizedUri.startsWith("/api/bookings/") && normalizedUri.endsWith("/cancel")) {
            return new BucketSpec("booking_mutation", mutationMaxRequests);
        }
        return null;
    }

    private WindowCounter advanceCounter(WindowCounter existing, Instant now) {
        if (existing == null || !now.isBefore(existing.windowStart.plus(window))) {
            return new WindowCounter(now);
        }
        return existing;
    }

    private void evictExpired(Instant now) {
        counters.entrySet().removeIf(entry -> !now.isBefore(entry.getValue().windowStart.plus(window)));
    }

    private record BucketSpec(String name, int limit) {}

    private record AttemptResult(boolean allowed, long retryAfterSeconds) {}

    private static final class WindowCounter {
        private final Instant windowStart;
        private int count;

        private WindowCounter(Instant windowStart) {
            this.windowStart = windowStart;
        }

        private synchronized AttemptResult recordAttempt(Instant now, Duration window, int limit) {
            if (count >= limit) {
                long remaining = Duration.between(now, windowStart.plus(window)).getSeconds();
                return new AttemptResult(false, remaining + 1);
            }
            count++;
            return new AttemptResult(true, 0);
        }
    }
}
