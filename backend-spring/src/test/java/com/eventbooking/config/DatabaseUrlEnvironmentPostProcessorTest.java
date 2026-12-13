package com.eventbooking.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.core.env.MapPropertySource;
import org.springframework.mock.env.MockEnvironment;

class DatabaseUrlEnvironmentPostProcessorTest {

    private final DatabaseUrlEnvironmentPostProcessor processor =
            new DatabaseUrlEnvironmentPostProcessor();

    @Test
    void convertsPostgresDatabaseUrlIntoJdbcDatasourceProperties() {
        MockEnvironment env = new MockEnvironment();
        env.getPropertySources()
                .addFirst(new MapPropertySource(
                        "mockEnv",
                        Map.of(
                                "DATABASE_URL",
                                "postgresql://neondb_owner:pass%40word@ep-cold.neon.tech:5432/neondb?sslmode=require&channel_binding=require")));

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("spring.datasource.url"))
                .isEqualTo("jdbc:postgresql://ep-cold.neon.tech:5432/neondb?sslmode=require&channelBinding=require");
        assertThat(env.getProperty("spring.datasource.username")).isEqualTo("neondb_owner");
        assertThat(env.getProperty("spring.datasource.password")).isEqualTo("pass@word");
    }

    @Test
    void preservesExplicitJdbcDatasourceUrlWithoutOverwriting() {
        MockEnvironment env = new MockEnvironment();
        env.getPropertySources()
                .addFirst(new MapPropertySource(
                        "mockEnv",
                        Map.of(
                                "SPRING_DATASOURCE_URL",
                                "jdbc:postgresql://localhost:5434/ticketing_spring",
                                "DATABASE_URL",
                                "postgresql://other:secret@remote/db")));

        processor.postProcessEnvironment(env, new SpringApplication());

        assertThat(env.getProperty("spring.datasource.url")).isNull();
    }
}
