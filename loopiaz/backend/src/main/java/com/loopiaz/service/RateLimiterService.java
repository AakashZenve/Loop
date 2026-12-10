package com.loopiaz.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Collections;
import java.util.Deque;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Distributed-ready sliding-window rate limiter (Redis atomic Lua in prod, bounded local fallback).
 */
@Service
public class RateLimiterService {

    private static final int MAX_LOCAL_KEYS = 50_000;
    private static final DefaultRedisScript<Long> ATOMIC_INCR_EXPIRE_SCRIPT = new DefaultRedisScript<>(
            "local c = redis.call('INCR', KEYS[1])\n" +
            "if c == 1 then redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1])) end\n" +
            "return c",
            Long.class
    );

    private final Map<String, Deque<Instant>> requestTimestamps = new ConcurrentHashMap<>();
    private final int maxRequests;
    private final long windowSeconds;
    private final StringRedisTemplate redisTemplate;

    public RateLimiterService(
            @Value("${loopiaz.support.rate-limit.max-requests:5}") int maxRequests,
            @Value("${loopiaz.support.rate-limit.window-seconds:600}") long windowSeconds,
            @Autowired(required = false) StringRedisTemplate redisTemplate) {
        this.maxRequests = Math.max(1, maxRequests);
        this.windowSeconds = Math.max(1, windowSeconds);
        this.redisTemplate = redisTemplate;
    }

    public boolean tryConsume(String key) {
        if (key == null || key.isBlank()) {
            return true;
        }
        if (redisTemplate != null) {
            try {
                long bucket = Instant.now().getEpochSecond() / windowSeconds;
                String redisKey = "loopiaz:rl:svc:" + key + ":" + bucket;
                Long count = redisTemplate.execute(
                        Objects.requireNonNull(ATOMIC_INCR_EXPIRE_SCRIPT),
                        Objects.requireNonNull(Collections.singletonList(redisKey)),
                        String.valueOf(windowSeconds + 5L)
                );
                if (count != null) {
                    return count <= maxRequests;
                }
            } catch (Exception ignored) {
            }
        }
        Instant now = Instant.now();
        Instant cutoff = now.minusSeconds(windowSeconds);
        if (requestTimestamps.size() > MAX_LOCAL_KEYS) {
            requestTimestamps.entrySet().removeIf(e -> e.getValue().isEmpty() || e.getValue().peekLast().isBefore(cutoff));
        }
        Deque<Instant> timestamps = requestTimestamps.computeIfAbsent(key, k -> new ArrayDeque<>());
        synchronized (timestamps) {
            while (!timestamps.isEmpty() && timestamps.peekFirst().isBefore(cutoff)) {
                timestamps.pollFirst();
            }
            if (timestamps.size() >= maxRequests) {
                return false;
            }
            timestamps.addLast(now);
            return true;
        }
    }

    public void reset() {
        requestTimestamps.clear();
    }
}
