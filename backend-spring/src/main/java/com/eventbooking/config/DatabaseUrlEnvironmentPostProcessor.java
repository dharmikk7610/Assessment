package com.eventbooking.config;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;

public class DatabaseUrlEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

    private static final String PROPERTY_SOURCE_NAME = "renderDatabaseUrlOverrides";

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        String configuredJdbcUrl = trimToNull(environment.getProperty("spring.datasource.url"));
        if (configuredJdbcUrl != null && configuredJdbcUrl.startsWith("jdbc:")) {
            return;
        }

        String rawCandidate = trimToNull(environment.getProperty("SPRING_DATASOURCE_URL"));
        if (rawCandidate == null) {
            rawCandidate = configuredJdbcUrl;
        }
        if (rawCandidate == null) {
            rawCandidate = trimToNull(environment.getProperty("DATABASE_URL"));
        }
        if (rawCandidate == null || !isPostgresUri(rawCandidate)) {
            return;
        }

        String normalizedUriText = rawCandidate.startsWith("postgres://")
                ? "postgresql://" + rawCandidate.substring("postgres://".length())
                : rawCandidate;
        URI uri = URI.create(normalizedUriText);
        if (uri.getHost() == null || uri.getRawPath() == null) {
            return;
        }

        StringBuilder jdbcUrl = new StringBuilder("jdbc:postgresql://").append(uri.getHost());
        if (uri.getPort() > 0) {
            jdbcUrl.append(':').append(uri.getPort());
        }
        jdbcUrl.append(uri.getRawPath());

        String rawQuery = uri.getRawQuery();
        if (rawQuery != null && !rawQuery.isBlank()) {
            jdbcUrl.append('?').append(rawQuery.replace("channel_binding=", "channelBinding="));
        }

        Map<String, Object> overrides = new LinkedHashMap<>();
        overrides.put("spring.datasource.url", jdbcUrl.toString());

        String rawUserInfo = uri.getRawUserInfo();
        if (rawUserInfo != null && !rawUserInfo.isBlank()) {
            String[] parts = rawUserInfo.split(":", 2);
            String existingUser = trimToNull(environment.getProperty("spring.datasource.username"));
            if (existingUser == null && parts.length >= 1 && !parts[0].isEmpty()) {
                overrides.put("spring.datasource.username", URLDecoder.decode(parts[0], StandardCharsets.UTF_8));
            }
            String existingPassword = trimToNull(environment.getProperty("spring.datasource.password"));
            if (existingPassword == null && parts.length == 2 && !parts[1].isEmpty()) {
                overrides.put("spring.datasource.password", URLDecoder.decode(parts[1], StandardCharsets.UTF_8));
            }
        }

        environment.getPropertySources().addFirst(new MapPropertySource(PROPERTY_SOURCE_NAME, overrides));
    }

    @Override
    public int getOrder() {
        return Ordered.LOWEST_PRECEDENCE;
    }

    private static boolean isPostgresUri(String candidate) {
        return candidate.startsWith("postgresql://") || candidate.startsWith("postgres://");
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
