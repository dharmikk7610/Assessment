package com.eventbooking.service;

import com.eventbooking.dto.request.LoginRequest;
import com.eventbooking.dto.request.RegisterRequest;
import com.eventbooking.dto.response.AuthResponse;
import com.eventbooking.dto.response.PublicUserDto;
import com.eventbooking.entity.AuditAction;
import com.eventbooking.entity.AuditEntityType;
import com.eventbooking.entity.Role;
import com.eventbooking.entity.User;
import com.eventbooking.exception.ConflictException;
import com.eventbooking.exception.UnauthorizedException;
import com.eventbooking.mapper.UserMapper;
import com.eventbooking.repository.UserRepository;
import com.eventbooking.security.JwtService;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuditLogService auditLogService;

    public AuthService(
            UserRepository userRepository,
            PasswordEncoder passwordEncoder,
            JwtService jwtService,
            AuditLogService auditLogService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.auditLogService = auditLogService;
    }

    @Transactional
    public PublicUserDto register(RegisterRequest request, String ipAddress) {
        String normalizedName = request.name().trim();
        String normalizedEmail = normalizeEmail(request.email());

        if (userRepository.existsByEmail(normalizedEmail)) {
            throw new ConflictException("An account with this email already exists", "EMAIL_TAKEN");
        }

        String passwordHash = passwordEncoder.encode(request.password());
        User saved;
        try {
            saved = userRepository.save(new User(normalizedName, normalizedEmail, passwordHash, Role.USER));
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("An account with this email already exists", "EMAIL_TAKEN");
        }

        String entityId = saved.getId() != null ? saved.getId().toString() : null;
        auditLogService.record(
                saved,
                saved.getEmail(),
                AuditAction.USER_REGISTERED,
                AuditEntityType.USER,
                entityId,
                Map.of("role", saved.getRole().name()),
                ipAddress);

        return UserMapper.toPublicUser(saved);
    }

    public AuthResponse login(LoginRequest request, String ipAddress) {
        String normalizedEmail = normalizeEmail(request.email());
        Optional<User> optionalUser = userRepository.findByEmail(normalizedEmail);

        if (optionalUser.isEmpty()
                || !passwordEncoder.matches(request.password(), optionalUser.get().getPassword())) {
            User actor = optionalUser.orElse(null);
            String actorId = actor != null && actor.getId() != null ? actor.getId().toString() : null;
            auditLogService.record(
                    actor,
                    normalizedEmail,
                    AuditAction.LOGIN_FAILED,
                    AuditEntityType.AUTH,
                    actorId,
                    Map.of("reason", "invalid_credentials"),
                    ipAddress);
            throw new UnauthorizedException("Invalid email or password", "INVALID_CREDENTIALS");
        }

        User user = optionalUser.get();
        String token = jwtService.generateToken(user.getId(), user.getRole());
        String entityId = user.getId() != null ? user.getId().toString() : null;
        auditLogService.record(
                user,
                user.getEmail(),
                AuditAction.LOGIN_SUCCESS,
                AuditEntityType.AUTH,
                entityId,
                Map.of("role", user.getRole().name()),
                ipAddress);

        return new AuthResponse(token, UserMapper.toPublicUser(user));
    }

    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
