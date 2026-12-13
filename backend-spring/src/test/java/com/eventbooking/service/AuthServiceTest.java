package com.eventbooking.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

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
import com.eventbooking.repository.UserRepository;
import com.eventbooking.security.JwtService;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private JwtService jwtService;

    @Mock
    private AuditLogService auditLogService;

    @InjectMocks
    private AuthService authService;

    @Test
    void registerNormalizesEmailForcesUserRoleAndRecordsAuditLog() {
        when(userRepository.existsByEmail("asha@example.com")).thenReturn(false);
        when(passwordEncoder.encode("Password123")).thenReturn("$2a$10$encoded");
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        PublicUserDto created = authService.register(
                new RegisterRequest("  Asha Patel ", "  Asha@Example.com ", "Password123"), "127.0.0.1");

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());
        assertThat(captor.getValue().getEmail()).isEqualTo("asha@example.com");
        assertThat(captor.getValue().getName()).isEqualTo("Asha Patel");
        assertThat(captor.getValue().getRole()).isEqualTo(Role.USER);
        assertThat(created.role()).isEqualTo(Role.USER);
        verify(auditLogService).record(
                any(),
                eq("asha@example.com"),
                eq(AuditAction.USER_REGISTERED),
                eq(AuditEntityType.USER),
                any(),
                any(),
                eq("127.0.0.1"));
    }

    @Test
    void registerRejectsDuplicateEmailWithConflict() {
        when(userRepository.existsByEmail("asha@example.com")).thenReturn(true);

        assertThatThrownBy(() -> authService.register(
                        new RegisterRequest("Asha", "asha@example.com", "Password123"), "127.0.0.1"))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void loginReturnsJwtOnValidCredentialsAndRejectsInvalidCredentialsUniformly() {
        User user = new User("Asha", "asha@example.com", "$2a$10$hash", Role.USER);
        when(userRepository.findByEmail("asha@example.com")).thenReturn(Optional.of(user));
        when(passwordEncoder.matches("Password123", "$2a$10$hash")).thenReturn(true);
        when(passwordEncoder.matches("WrongPass1", "$2a$10$hash")).thenReturn(false);
        when(jwtService.generateToken(any(), eq(Role.USER))).thenReturn("jwt-token");

        AuthResponse success = authService.login(new LoginRequest("asha@example.com", "Password123"), "10.0.0.1");
        assertThat(success.token()).isEqualTo("jwt-token");
        assertThat(success.user().email()).isEqualTo("asha@example.com");

        assertThatThrownBy(() -> authService.login(new LoginRequest("asha@example.com", "WrongPass1"), "10.0.0.1"))
                .isInstanceOf(UnauthorizedException.class);
        verify(auditLogService).record(
                any(),
                eq("asha@example.com"),
                eq(AuditAction.LOGIN_FAILED),
                eq(AuditEntityType.AUTH),
                any(),
                any(),
                eq("10.0.0.1"));
    }
}
