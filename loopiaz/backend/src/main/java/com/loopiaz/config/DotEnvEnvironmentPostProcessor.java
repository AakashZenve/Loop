package com.loopiaz.config;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.env.EnvironmentPostProcessor;
import org.springframework.core.Ordered;
import org.springframework.core.env.ConfigurableEnvironment;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.MutablePropertySources;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Automatically loads key=value entries from backend/.env (or .env) into the Spring
 * Environment on startup so API keys, database passwords, and SMTP secrets stored in
 * backend/.env resolve cleanly without manually exporting OS environment variables.
 *
 * Precedence: OS environment variables and @TestPropertySource remain higher priority.
 */
public class DotEnvEnvironmentPostProcessor implements EnvironmentPostProcessor, Ordered {

    static final String PROPERTY_SOURCE_NAME = "loopiazDotEnv";
    private static final String INLINED_TEST_PROPERTIES = "Inlined Test Properties";

    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 20;
    }

    @Override
    public void postProcessEnvironment(ConfigurableEnvironment environment, SpringApplication application) {
        MutablePropertySources sources = environment.getPropertySources();
        String explicitFile = environment.getProperty("LOOPIAZ_ENV_FILE");

        // Keep @TestPropertySource integration tests isolated from user's local .env file
        if ((explicitFile == null || explicitFile.isBlank()) && sources.contains(INLINED_TEST_PROPERTIES)) {
            return;
        }

        Path envPath = resolveEnvFile(explicitFile);
        if (envPath == null) {
            return;
        }

        Map<String, Object> parsed = parseDotEnv(envPath);
        if (parsed.isEmpty()) {
            return;
        }

        MapPropertySource dotEnvSource = new MapPropertySource(PROPERTY_SOURCE_NAME, parsed);
        if (sources.contains("systemEnvironment")) {
            sources.addAfter("systemEnvironment", dotEnvSource);
        } else {
            sources.addFirst(dotEnvSource);
        }
    }

    static Path resolveEnvFile(String explicitPath) {
        if (explicitPath != null && !explicitPath.isBlank()) {
            Path p = Paths.get(explicitPath.trim());
            return Files.isRegularFile(p) ? p : null;
        }
        for (String candidate : List.of(".env", "backend/.env", "../backend/.env")) {
            Path p = Paths.get(candidate);
            if (Files.isRegularFile(p)) {
                return p;
            }
        }
        return null;
    }

    static Map<String, Object> parseDotEnv(Path envFile) {
        Map<String, Object> values = new LinkedHashMap<>();
        try {
            List<String> lines = Files.readAllLines(envFile, StandardCharsets.UTF_8);
            for (String rawLine : lines) {
                String line = rawLine.trim();
                if (line.isEmpty() || line.startsWith("#")) {
                    continue;
                }
                if (line.startsWith("export ")) {
                    line = line.substring(7).trim();
                }
                int eqIdx = line.indexOf('=');
                if (eqIdx <= 0) {
                    continue;
                }
                String key = line.substring(0, eqIdx).trim();
                String val = line.substring(eqIdx + 1).trim();

                if ((val.startsWith("\"") && val.endsWith("\"") && val.length() >= 2)
                        || (val.startsWith("'") && val.endsWith("'") && val.length() >= 2)) {
                    val = val.substring(1, val.length() - 1);
                }

                // Skip empty assignments so property placeholders preserve their configured defaults
                if (!key.isEmpty() && !val.isEmpty()) {
                    values.put(key, val);
                }
            }
        } catch (IOException ignored) {
        }
        return values;
    }
}
