package com.eventbooking.config;

import com.eventbooking.entity.Role;
import com.eventbooking.entity.User;
import com.eventbooking.repository.UserRepository;
import java.util.Locale;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.crypto.password.PasswordEncoder;

@Configuration
public class AdminSeedRunner {

    private static final Logger log = LoggerFactory.getLogger(AdminSeedRunner.class);

    @Bean
    public CommandLineRunner seedAdminUser(
            ObjectProvider<UserRepository> userRepositoryProvider,
            PasswordEncoder passwordEncoder,
            @Value("${app.seed.admin.email:}") String adminEmail,
            @Value("${app.seed.admin.password:}") String adminPassword,
            @Value("${app.seed.admin.name:Platform Admin}") String adminName) {
        return args -> {
            UserRepository userRepository = userRepositoryProvider.getIfAvailable();
            if (userRepository == null
                    || adminEmail == null
                    || adminEmail.isBlank()
                    || adminPassword == null
                    || adminPassword.isBlank()) {
                return;
            }
            String normalizedEmail = adminEmail.trim().toLowerCase(Locale.ROOT);
            if (userRepository.existsByEmail(normalizedEmail)) {
                return;
            }
            String trimmedName = (adminName == null || adminName.isBlank()) ? "Platform Admin" : adminName.trim();
            userRepository.save(new User(
                    trimmedName,
                    normalizedEmail,
                    passwordEncoder.encode(adminPassword),
                    Role.ADMIN));
            log.info("Seeded default admin account {}", normalizedEmail);
        };
    }
}
