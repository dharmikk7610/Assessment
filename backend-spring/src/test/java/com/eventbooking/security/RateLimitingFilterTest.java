package com.eventbooking.security;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.FilterChain;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class RateLimitingFilterTest {

    @Test
    void enforcesAuthLimitPerIpReturnsRetryAfterAndResetsAfterWindow() throws Exception {
        AtomicReference<Instant> currentTime =
                new AtomicReference<>(Instant.parse("2030-01-01T10:00:00Z"));
        Clock mutableClock = new Clock() {
            @Override
            public ZoneOffset getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(java.time.ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return currentTime.get();
            }
        };

        RateLimitingFilter filter = new RateLimitingFilter(
                true, 2, 10, Duration.ofSeconds(60), new ObjectMapper(), mutableClock);

        for (int i = 0; i < 2; i++) {
            MockHttpServletRequest req = new MockHttpServletRequest("POST", "/api/auth/login");
            req.setRemoteAddr("192.0.2.10");
            MockHttpServletResponse res = new MockHttpServletResponse();
            FilterChain chain = new MockFilterChain();
            filter.doFilter(req, res, chain);
            assertThat(res.getStatus()).isEqualTo(200);
        }

        // 3rd request from same IP exceeds auth limit of 2 -> 429
        MockHttpServletRequest blockedReq = new MockHttpServletRequest("POST", "/api/auth/login");
        blockedReq.setRemoteAddr("192.0.2.10");
        MockHttpServletResponse blockedRes = new MockHttpServletResponse();
        filter.doFilter(blockedReq, blockedRes, new MockFilterChain());

        assertThat(blockedRes.getStatus()).isEqualTo(429);
        assertThat(blockedRes.getHeader("Retry-After")).isNotBlank();
        assertThat(blockedRes.getContentAsString()).contains("RATE_LIMIT_EXCEEDED");

        // Advance clock past window -> next request succeeds
        currentTime.set(currentTime.get().plusSeconds(61));
        MockHttpServletRequest afterWindowReq = new MockHttpServletRequest("POST", "/api/auth/login/");
        afterWindowReq.setRemoteAddr("192.0.2.10");
        MockHttpServletResponse afterWindowRes = new MockFilterChain() != null ? new MockHttpServletResponse() : null;
        filter.doFilter(afterWindowReq, afterWindowRes, new MockFilterChain());

        assertThat(afterWindowRes.getStatus()).isEqualTo(200);
    }
}
