package com.eventbooking.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.eventbooking.entity.Role;
import com.eventbooking.exception.UnauthorizedException;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Base64;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class JwtServiceTest {

    private static final String SECRET = "unit-test-secret-key-at-least-32-characters-long";

    @Test
    void signsAndVerifiesTokenWithSubjectAndRole() {
        Clock clock = Clock.fixed(Instant.parse("2030-01-01T10:00:00Z"), ZoneOffset.UTC);
        JwtService jwtService = new JwtService(SECRET, 3_600_000L, clock);
        UUID userId = UUID.randomUUID();

        String token = jwtService.generateToken(userId, Role.ADMIN);
        AuthenticatedUser parsed = jwtService.verifyToken(token);

        assertThat(parsed.id()).isEqualTo(userId);
        assertThat(parsed.role()).isEqualTo(Role.ADMIN);
    }

    @Test
    void rejectsExpiredTokenAccordingToClock() {
        Instant issuedAt = Instant.parse("2030-01-01T10:00:00Z");
        JwtService issuer = new JwtService(SECRET, 60_000L, Clock.fixed(issuedAt, ZoneOffset.UTC));
        JwtService verifierAfterExpiry = new JwtService(
                SECRET, 60_000L, Clock.fixed(issuedAt.plusSeconds(120), ZoneOffset.UTC));

        String token = issuer.generateToken(UUID.randomUUID(), Role.USER);

        assertThatThrownBy(() -> verifierAfterExpiry.verifyToken(token))
                .isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void rejectsUnsignedAlgNoneAndTamperedTokens() {
        JwtService jwtService = new JwtService(SECRET, 3_600_000L, Clock.systemUTC());
        String header = Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString("{\"alg\":\"none\",\"typ\":\"JWT\"}".getBytes(StandardCharsets.UTF_8));
        String payload = Base64.getUrlEncoder()
                .withoutPadding()
                .encodeToString(("{\"sub\":\"" + UUID.randomUUID() + "\",\"role\":\"ADMIN\"}")
                        .getBytes(StandardCharsets.UTF_8));
        String unsigned = header + "." + payload + ".";

        assertThatThrownBy(() -> jwtService.verifyToken(unsigned))
                .isInstanceOf(UnauthorizedException.class);
        assertThatThrownBy(() -> jwtService.verifyToken("not.a.jwt"))
                .isInstanceOf(UnauthorizedException.class);
    }

    @Test
    void failsFastOnWeakSecretOrInvalidExpiration() {
        assertThatThrownBy(() -> new JwtService("too-short", 3_600_000L, Clock.systemUTC()))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> new JwtService(SECRET, 0L, Clock.systemUTC()))
                .isInstanceOf(IllegalStateException.class);
    }
}
