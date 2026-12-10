package com.loopiaz.config;

import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

@SuppressWarnings("null")
class DotEnvEnvironmentPostProcessorTest {

    @Test
    void loadsKeysFromDotEnvWhileSkippingCommentsAndEmptyValues() throws Exception {
        Path tempEnv = Files.createTempFile("loopiaz-test-", ".env");
        try {
            Files.writeString(tempEnv, """
                    # Database & Twilio configuration
                    TWILIO_ACCOUNT_SID="AC_TEST_12345"
                    export TWILIO_AUTH_TOKEN='secret=token=abc'
                    DB_PASSWORD=
                    LOCAL_DB_PASSWORD=test_local_db_pw_123
                    """, StandardCharsets.UTF_8);

            StandardEnvironment env = new StandardEnvironment();
            env.getPropertySources().addFirst(new MapPropertySource("LOOPIAZ_ENV_FILE_SRC",
                    Map.of("LOOPIAZ_ENV_FILE", tempEnv.toString())));

            DotEnvEnvironmentPostProcessor processor = new DotEnvEnvironmentPostProcessor();
            processor.postProcessEnvironment(env, new SpringApplication());

            assertEquals("AC_TEST_12345", env.getProperty("TWILIO_ACCOUNT_SID"));
            assertEquals("secret=token=abc", env.getProperty("TWILIO_AUTH_TOKEN"));
            assertEquals("test_local_db_pw_123", env.getProperty("LOCAL_DB_PASSWORD"));
            assertNull(env.getProperty("DB_PASSWORD"), "Blank env assignment must not override defaults");
        } finally {
            Files.deleteIfExists(tempEnv);
        }
    }
}
