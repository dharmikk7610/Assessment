package com.eventbooking.integration;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.eventbooking.TestcontainersConfiguration;
import com.eventbooking.entity.AuditAction;
import com.eventbooking.entity.AuditEntityType;
import com.eventbooking.entity.AuditLog;
import com.eventbooking.repository.AuditLogRepository;
import com.eventbooking.service.AuditLogService;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Autowired
    private AuditLogService auditLogService;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @BeforeEach
    void cleanDb() {
        jdbcTemplate.execute("TRUNCATE TABLE audit_logs, bookings, events, users CASCADE");
    }

    @Test
    void registersLogsInAndProtectsRoutesEndToEnd() throws Exception {
        // Unauthenticated requests to protected routes are rejected with JSON 401
        mockMvc.perform(get("/api/bookings/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));

        // Register (even attempting role=ADMIN in JSON cannot elevate privileges)
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                "{\"name\":\"Asha Patel\",\"email\":\"  Asha@Example.com \",\"password\":\"Password123\",\"role\":\"ADMIN\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.email").value("asha@example.com"))
                .andExpect(jsonPath("$.user.role").value("USER"));

        // Duplicate email returns 409 EMAIL_TAKEN
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Asha\",\"email\":\"asha@example.com\",\"password\":\"Password123\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.error.code").value("EMAIL_TAKEN"));

        // Login with normalized email succeeds; wrong password returns 401
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"asha@example.com\",\"password\":\"WrongPassword1\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("INVALID_CREDENTIALS"));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"ASHA@example.com\",\"password\":\"Password123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.role").value("USER"));
    }

    @Test
    void auditLogServiceRedactsSensitiveKeysBeforePersistence() {
        auditLogService.record(
                null,
                "user@example.com",
                AuditAction.LOGIN_FAILED,
                AuditEntityType.AUTH,
                null,
                Map.of(
                        "reason", "invalid_credentials",
                        "password", "SecretPass123",
                        "jwtToken", "abc.def.ghi",
                        "authorizationHeader", "Bearer xyz"),
                "127.0.0.1");

        AuditLog saved = auditLogRepository.findAll().get(0);
        assertThat(saved.getMetadata()).containsEntry("reason", "invalid_credentials");
        assertThat(saved.getMetadata()).doesNotContainKeys("password", "jwtToken", "authorizationHeader");
    }
}
