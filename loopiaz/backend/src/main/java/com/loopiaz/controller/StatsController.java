package com.loopiaz.controller;

import com.loopiaz.service.CatalogCacheService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.InetAddress;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class StatsController {

    private final CatalogCacheService catalogCacheService;
    private final JdbcTemplate jdbcTemplate;
    private final String instanceId;

    public StatsController(
            CatalogCacheService catalogCacheService,
            JdbcTemplate jdbcTemplate,
            @Value("${server.port:8080}") String port) {
        this.catalogCacheService = catalogCacheService;
        this.jdbcTemplate = jdbcTemplate;
        String host = "local";
        try {
            host = InetAddress.getLocalHost().getHostName();
        } catch (Exception ignored) {
        }
        this.instanceId = computeOpaqueInstanceId(host + ":" + port);
    }

    private static String computeOpaqueInstanceId(String raw) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(raw.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder("lpz-");
            for (int i = 0; i < 4; i++) {
                sb.append(String.format("%02x", digest[i]));
            }
            return sb.toString();
        } catch (Exception e) {
            return "lpz-node";
        }
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        Map<String, Object> resp = new HashMap<>();
        resp.put("status", "UP");
        resp.put("platform", "Loopiaz Platform Backend");
        resp.put("version", "1.0.0");
        resp.put("instanceId", instanceId);
        return ResponseEntity.ok(resp);
    }

    @GetMapping("/health/live")
    public ResponseEntity<Map<String, Object>> liveness() {
        return ResponseEntity.ok(Map.of("status", "UP", "instanceId", instanceId));
    }

    @GetMapping("/health/ready")
    public ResponseEntity<Map<String, Object>> readiness() {
        try {
            jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            return ResponseEntity.ok(Map.of("status", "READY", "database", "UP", "instanceId", instanceId));
        } catch (Exception ex) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("status", "NOT_READY", "database", "DOWN", "instanceId", instanceId));
        }
    }

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getStats() {
        return ResponseEntity.ok(catalogCacheService.getPlatformStats());
    }
}
