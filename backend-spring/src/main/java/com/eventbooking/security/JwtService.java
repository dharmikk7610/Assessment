package com.eventbooking.security;

import com.eventbooking.entity.Role;
import com.eventbooking.exception.UnauthorizedException;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class JwtService {

    private final SecretKey signingKey;
    private final long expiresInMs;
    private final Clock clock;

    @Autowired
    public JwtService(
            @Value("${app.jwt.secret}") String secret,
            @Value("${app.jwt.expires-in-ms}") long expiresInMs,
            Clock clock) {
        if (secret == null || secret.getBytes(StandardCharsets.UTF_8).length < 32) {
            throw new IllegalStateException("JWT secret must be at least 32 bytes long");
        }
        if (expiresInMs <= 0) {
            throw new IllegalStateException("JWT expiration must be positive");
        }
        this.signingKey = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
        this.expiresInMs = expiresInMs;
        this.clock = clock;
    }

    public String generateToken(UUID userId, Role role) {
        Instant now = clock.instant();
        Instant expiration = now.plusMillis(expiresInMs);
        return Jwts.builder()
                .subject(userId.toString())
                .claim("role", role.name())
                .issuedAt(Date.from(now))
                .expiration(Date.from(expiration))
                .signWith(signingKey, Jwts.SIG.HS256)
                .compact();
    }

    public AuthenticatedUser verifyToken(String token) {
        if (token == null || token.isBlank()) {
            throw new UnauthorizedException("Invalid or expired token", "INVALID_TOKEN");
        }
        try {
            Claims claims = Jwts.parser()
                    .clock(() -> Date.from(clock.instant()))
                    .verifyWith(signingKey)
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();

            String subject = claims.getSubject();
            String roleName = claims.get("role", String.class);
            if (subject == null || roleName == null) {
                throw new UnauthorizedException("Invalid or expired token", "INVALID_TOKEN");
            }
            return new AuthenticatedUser(UUID.fromString(subject), Role.valueOf(roleName));
        } catch (JwtException | IllegalArgumentException ex) {
            throw new UnauthorizedException("Invalid or expired token", "INVALID_TOKEN");
        }
    }
}
