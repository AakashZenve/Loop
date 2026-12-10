package com.loopiaz.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Base64;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Lightweight HTTP transport for Twilio REST APIs (Verify v2 & Programmable SMS)
 * built on Java's standard HttpClient with HTTP Basic Authentication.
 */
@Component
public class TwilioHttpTransport {

    private final HttpClient httpClient;
    private final ObjectMapper objectMapper;

    public TwilioHttpTransport(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public TwilioApiResponse postForm(
            String url,
            String accountSid,
            String authToken,
            Map<String, String> formParams) throws IOException, InterruptedException {
        String encodedBody = formParams.entrySet().stream()
                .map(entry -> urlEncode(entry.getKey()) + "=" + urlEncode(entry.getValue()))
                .collect(Collectors.joining("&"));

        String basicCreds = Base64.getEncoder().encodeToString(
                (accountSid + ":" + authToken).getBytes(StandardCharsets.UTF_8)
        );

        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(15))
                .header("Authorization", "Basic " + basicCreds)
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("Accept", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(encodedBody, StandardCharsets.UTF_8))
                .build();

        HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        JsonNode json = null;
        if (response.body() != null && !response.body().isBlank()) {
            try {
                json = objectMapper.readTree(response.body());
            } catch (Exception ignored) {
            }
        }
        return new TwilioApiResponse(response.statusCode(), response.body(), json);
    }

    private String urlEncode(String value) {
        return URLEncoder.encode(value != null ? value : "", StandardCharsets.UTF_8);
    }

    public record TwilioApiResponse(int statusCode, String rawBody, JsonNode json) {
        public boolean isSuccess() {
            return statusCode >= 200 && statusCode < 300;
        }

        public String errorMessage(String fallback) {
            if (json != null && json.has("message") && !json.get("message").asText().isBlank()) {
                return json.get("message").asText();
            }
            return fallback;
        }
    }
}
