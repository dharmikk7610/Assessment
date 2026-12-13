package com.eventbooking.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.eventbooking.entity.Role;
import com.eventbooking.entity.User;
import com.eventbooking.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.crypto.password.PasswordEncoder;

@ExtendWith(MockitoExtension.class)
class AdminSeedRunnerTest {

    @Mock
    private ObjectProvider<UserRepository> userRepositoryProvider;

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    private final AdminSeedRunner runner = new AdminSeedRunner();

    @Test
    void seedsAdminIdempotentlyAndSkipsWhenUnconfiguredOrAlreadyPresent() throws Exception {
        when(userRepositoryProvider.getIfAvailable()).thenReturn(userRepository);
        when(userRepository.existsByEmail("admin@example.com")).thenReturn(false);
        when(passwordEncoder.encode("StrongPass1")).thenReturn("$2a$encoded");

        runner.seedAdminUser(userRepositoryProvider, passwordEncoder, "  ADMIN@Example.com ", "StrongPass1", "  ")
                .run();

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());
        assertThat(captor.getValue().getEmail()).isEqualTo("admin@example.com");
        assertThat(captor.getValue().getName()).isEqualTo("Platform Admin");
        assertThat(captor.getValue().getRole()).isEqualTo(Role.ADMIN);

        // Second run: existing email skipped cleanly
        when(userRepository.existsByEmail("admin@example.com")).thenReturn(true);
        runner.seedAdminUser(userRepositoryProvider, passwordEncoder, "admin@example.com", "StrongPass1", "Admin")
                .run();
        verify(userRepository).save(any());

        // Blank credentials or null repository: never interacts
        @SuppressWarnings("unchecked")
        ObjectProvider<UserRepository> emptyProvider = mock(ObjectProvider.class);
        when(emptyProvider.getIfAvailable()).thenReturn(null);
        runner.seedAdminUser(emptyProvider, passwordEncoder, "admin@example.com", "StrongPass1", "Admin").run();
        runner.seedAdminUser(userRepositoryProvider, passwordEncoder, "", "StrongPass1", "Admin").run();
        verify(userRepository, never()).existsByEmail("");
    }
}
