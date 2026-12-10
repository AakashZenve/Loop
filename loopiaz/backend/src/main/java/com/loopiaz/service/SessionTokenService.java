package com.loopiaz.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.model.UserSession;
import com.loopiaz.repository.UserSessionRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Manages short-lived access tokens and rotating refresh tokens.
 * Stores only SHA-256 token hashes in Redis and PostgreSQL/H2 user_sessions.
 */
@Service
public class SessionTokenService {

    private static final Logger log = LoggerFactory.getLogger(SessionTokenService.class);
    private static final String REDIS_ACCESS_PREFIX = "loopiaz:session:at:";
    private static final String REDIS_MFA_CHALLENGE_PREFIX = "loopiaz:mfa:challenge:";
    private static final int MAX_LOCAL_ENTRIES = 100_000;

    private final SecureRandom secureRandom = new SecureRandom();
    private final StringRedisTemplate redisTemplate;
    private final UserSessionRepository userSessionRepository;
    private final SecurityMonitorService securityMonitorService;
    private final ObjectMapper objectMapper;
    private final boolean useRedis;

    private final Map<String, CachedAccessSession> localAccessCache = new ConcurrentHashMap<>();
    private final Map<String, MfaChallengeEntry> localMfaChallenges = new ConcurrentHashMap<>();

    public SessionTokenService(
            @Autowired(required = false) StringRedisTemplate redisTemplate,
            UserSessionRepository userSessionRepository,
            SecurityMonitorService securityMonitorService,
            ObjectMapper objectMapper,
            @Value("${loopiaz.session.store:db}") String sessionStore) {
        this.redisTemplate = redisTemplate;
        this.userSessionRepository = userSessionRepository;
        this.securityMonitorService = securityMonitorService;
        this.objectMapper = objectMapper;
        this.useRedis = "redis".equalsIgnoreCase(sessionStore) && redisTemplate != null;
    }

    public boolean isRedisEnabled() {
        return useRedis;
    }

    public record IssuedSession(
            String accessToken,
            String refreshToken,
            String familyId,
            Instant accessExpiresAt,
            Instant refreshExpiresAt,
            boolean mfaVerified,
            boolean mfaRestricted) {
    }

    public record ResolvedAccess(
            Long userId,
            String familyId,
            long tokenVersion,
            boolean mfaVerified,
            boolean mfaRestricted) {
    }

    @Transactional
    public IssuedSession createSession(
            Long userId,
            long tokenVersion,
            boolean mfaVerified,
            boolean mfaRestricted,
            Duration accessTtl,
            Duration refreshTtl,
            String clientIp,
            String userAgent,
            String existingFamilyId) {
        String familyId = (existingFamilyId != null && !existingFamilyId.isBlank())
                ? existingFamilyId
                : generateOpaqueToken("fam", 18);
        String accessToken = generateOpaqueToken("lpz_at", 32);
        String refreshToken = generateOpaqueToken("lpz_rt", 32);
        String accessHash = sha256Hex(accessToken);
        String refreshHash = sha256Hex(refreshToken);

        Instant now = Instant.now();
        Instant accessExp = now.plus(accessTtl);
        Instant refreshExp = now.plus(refreshTtl);

        UserSession entity = new UserSession();
        entity.setUserId(userId);
        entity.setFamilyId(familyId);
        entity.setAccessTokenHash(accessHash);
        entity.setRefreshTokenHash(refreshHash);
        entity.setTokenVersion(tokenVersion);
        entity.setMfaVerified(mfaVerified);
        entity.setMfaRestricted(mfaRestricted);
        entity.setClientIp(truncate(clientIp, 64));
        entity.setUserAgentHash(userAgent != null ? sha256Hex(userAgent) : null);
        entity.setAccessExpiresAt(accessExp);
        entity.setRefreshExpiresAt(refreshExp);
        entity.setCreatedAt(now);
        userSessionRepository.save(entity);

        cacheAccessHash(accessHash, new ResolvedAccess(userId, familyId, tokenVersion, mfaVerified, mfaRestricted),
                accessTtl);
        return new IssuedSession(accessToken, refreshToken, familyId, accessExp, refreshExp, mfaVerified,
                mfaRestricted);
    }

    public Optional<ResolvedAccess> resolveAccess(String rawAccessToken) {
        if (rawAccessToken == null || rawAccessToken.isBlank())
            return Optional.empty();
        String accessHash = sha256Hex(rawAccessToken.trim());

        if (useRedis) {
            try {
                String json = redisTemplate.opsForValue().get(REDIS_ACCESS_PREFIX + accessHash);
                if (json != null) {
                    ResolvedAccess parsed = objectMapper.readValue(json, ResolvedAccess.class);
                    return Optional.of(parsed);
                }
            } catch (Exception ex) {
                log.warn("Redis access session lookup unavailable, checking DB: {}", ex.getMessage());
            }
        }

        CachedAccessSession cached = localAccessCache.get(accessHash);
        if (cached != null && cached.expiresAtMs > System.currentTimeMillis()) {
            return Optional.of(cached.access);
        }

        Optional<UserSession> dbOpt = userSessionRepository.findByAccessTokenHash(accessHash);
        if (dbOpt.isEmpty())
            return Optional.empty();
        UserSession s = dbOpt.get();
        if (s.isRevoked() || s.getAccessExpiresAt().isBefore(Instant.now())) {
            return Optional.empty();
        }
        ResolvedAccess resolved = new ResolvedAccess(
                s.getUserId(), s.getFamilyId(), s.getTokenVersion(), s.isMfaVerified(), s.isMfaRestricted());
        Duration rem = Duration.between(Instant.now(), s.getAccessExpiresAt());
        if (!rem.isNegative() && !rem.isZero()) {
            cacheAccessHash(accessHash, resolved, rem);
        }
        return Optional.of(resolved);
    }

    public Optional<Long> findRefreshSessionUserId(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank())
            return Optional.empty();
        String refreshHash = sha256Hex(rawRefreshToken.trim());
        Optional<UserSession> sessionOpt = userSessionRepository.findByRefreshTokenHash(refreshHash);
        return sessionOpt.isPresent() ? Optional.ofNullable(sessionOpt.get().getUserId()) : Optional.empty();
    }

    public Optional<UserSession> findActiveRefreshSession(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank())
            return Optional.empty();
        String refreshHash = sha256Hex(rawRefreshToken.trim());
        return userSessionRepository.findByRefreshTokenHash(refreshHash)
                .filter(s -> !s.isRotated() && !s.isRevoked() && !s.getRefreshExpiresAt().isBefore(Instant.now()));
    }

    @Transactional
    public Optional<IssuedSession> rotateRefreshToken(
            String rawRefreshToken,
            long currentUserTokenVersion,
            Duration accessTtl,
            Duration refreshTtl,
            String clientIp,
            String userAgent) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank())
            return Optional.empty();
        String refreshHash = sha256Hex(rawRefreshToken.trim());
        Optional<UserSession> opt = userSessionRepository.findByRefreshTokenHash(refreshHash);
        if (opt.isEmpty()) {
            return Optional.empty();
        }
        UserSession current = opt.get();

        // Reuse / replay detection on already rotated or revoked refresh token
        if (current.isRotated() || current.isRevoked()) {
            revokeFamily(current.getFamilyId());
            securityMonitorService.recordEvent(
                    "AUTH_TOKEN_REUSE_DETECTED",
                    "CRITICAL",
                    current.getUserId(),
                    clientIp,
                    "session_family:" + current.getFamilyId(),
                    "Detected reuse of rotated or revoked refresh token; revoked entire session family");
            return Optional.empty();
        }

        if (current.getRefreshExpiresAt().isBefore(Instant.now())
                || current.getTokenVersion() != currentUserTokenVersion) {
            revokeFamily(current.getFamilyId());
            return Optional.empty();
        }

        current.setRotated(true);
        userSessionRepository.save(current);
        evictAccessHash(current.getAccessTokenHash());

        IssuedSession next = createSession(
                current.getUserId(),
                currentUserTokenVersion,
                current.isMfaVerified(),
                current.isMfaRestricted(),
                accessTtl,
                refreshTtl,
                clientIp,
                userAgent,
                current.getFamilyId());
        return Optional.of(next);
    }

    @Transactional
    public void invalidateSessionByAccessToken(String rawAccessToken) {
        if (rawAccessToken == null || rawAccessToken.isBlank())
            return;
        String accessHash = sha256Hex(rawAccessToken.trim());
        evictAccessHash(accessHash);
        userSessionRepository.findByAccessTokenHash(accessHash).ifPresent(s -> revokeFamily(s.getFamilyId()));
    }

    @Transactional
    public void invalidateSessionByRefreshToken(String rawRefreshToken) {
        if (rawRefreshToken == null || rawRefreshToken.isBlank())
            return;
        String refreshHash = sha256Hex(rawRefreshToken.trim());
        userSessionRepository.findByRefreshTokenHash(refreshHash).ifPresent(s -> revokeFamily(s.getFamilyId()));
    }

    @Transactional
    public void revokeFamily(String familyId) {
        if (familyId == null || familyId.isBlank())
            return;
        List<UserSession> sessions = userSessionRepository.findByFamilyId(familyId);
        for (UserSession s : sessions) {
            evictAccessHash(s.getAccessTokenHash());
        }
        userSessionRepository.revokeFamily(familyId);
    }

    @Transactional
    public void revokeAllForUser(Long userId) {
        if (userId == null)
            return;
        List<UserSession> active = userSessionRepository.findByUserIdAndRevokedFalse(userId);
        for (UserSession s : active) {
            evictAccessHash(s.getAccessTokenHash());
        }
        userSessionRepository.revokeAllForUser(userId);
    }

    // Legacy compatibility helpers (storeSession/resolveUserId/invalidateSession)
    public void storeSession(String token, Long userId, Duration ttl) {
        if (token == null || userId == null || ttl == null)
            return;
        cacheAccessHash(sha256Hex(token), new ResolvedAccess(userId, "legacy", 0L, false, false), ttl);
    }

    public Optional<Long> resolveUserId(String token) {
        Optional<ResolvedAccess> resolved = resolveAccess(token);
        return resolved.isPresent() ? Optional.ofNullable(resolved.get().userId()) : Optional.empty();
    }

    public void invalidateSession(String token) {
        invalidateSessionByAccessToken(token);
    }

    // Short-lived MFA challenge tokens (5 minutes, single-use)
    public String createMfaChallenge(Long userId) {
        String challenge = generateOpaqueToken("mfa", 24);
        String hash = sha256Hex(challenge);
        Duration ttl = Objects.requireNonNull(Duration.ofMinutes(5));
        if (useRedis) {
            try {
                String value = Objects.requireNonNull(String.valueOf(userId));
                redisTemplate.opsForValue().set(REDIS_MFA_CHALLENGE_PREFIX + hash, value, ttl);
                return challenge;
            } catch (Exception ex) {
                log.warn("Redis MFA challenge write failed, using local map: {}", ex.getMessage());
            }
        }
        if (localMfaChallenges.size() > MAX_LOCAL_ENTRIES) {
            long now = System.currentTimeMillis();
            localMfaChallenges.entrySet().removeIf(e -> e.getValue().expiresAtMs <= now);
        }
        localMfaChallenges.put(hash, new MfaChallengeEntry(userId, System.currentTimeMillis() + ttl.toMillis()));
        return challenge;
    }

    public Optional<Long> consumeMfaChallenge(String challengeToken) {
        if (challengeToken == null || challengeToken.isBlank())
            return Optional.empty();
        String hash = sha256Hex(challengeToken.trim());
        if (useRedis) {
            try {
                String key = REDIS_MFA_CHALLENGE_PREFIX + hash;
                String val = redisTemplate.opsForValue().getAndDelete(key);
                if (val != null) {
                    return Optional.of(Long.parseLong(val));
                }
                return Optional.empty();
            } catch (Exception ex) {
                log.warn("Redis MFA challenge consume failed: {}", ex.getMessage());
            }
        }
        MfaChallengeEntry entry = localMfaChallenges.remove(hash);
        if (entry != null && entry.expiresAtMs > System.currentTimeMillis()) {
            return Optional.of(entry.userId);
        }
        return Optional.empty();
    }

    public String generateOpaqueToken(String prefix, int randomBytes) {
        byte[] bytes = new byte[randomBytes];
        secureRandom.nextBytes(bytes);
        String encoded = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        return prefix + "_" + encoded;
    }

    public static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private void cacheAccessHash(String accessHash, ResolvedAccess resolved, Duration ttl) {
        if (useRedis) {
            try {
                String json = objectMapper.writeValueAsString(resolved);
                redisTemplate.opsForValue().set(REDIS_ACCESS_PREFIX + accessHash, Objects.requireNonNull(json),
                        Objects.requireNonNull(ttl));
                return;
            } catch (Exception ex) {
                log.warn("Redis session store unavailable on write, degrading to local cache + DB: {}",
                        ex.getMessage());
            }
        }
        if (localAccessCache.size() > MAX_LOCAL_ENTRIES) {
            long now = System.currentTimeMillis();
            localAccessCache.entrySet().removeIf(e -> e.getValue().expiresAtMs <= now);
            if (localAccessCache.size() > MAX_LOCAL_ENTRIES) {
                localAccessCache.clear();
            }
        }
        localAccessCache.put(accessHash,
                new CachedAccessSession(resolved, System.currentTimeMillis() + ttl.toMillis()));
    }

    private void evictAccessHash(String accessHash) {
        if (accessHash == null)
            return;
        localAccessCache.remove(accessHash);
        if (useRedis) {
            try {
                redisTemplate.delete(REDIS_ACCESS_PREFIX + accessHash);
            } catch (Exception ex) {
                log.warn("Redis session delete unavailable: {}", ex.getMessage());
            }
        }
    }

    private String truncate(String val, int max) {
        if (val == null)
            return null;
        return val.length() > max ? val.substring(0, max) : val;
    }

    private record CachedAccessSession(ResolvedAccess access, long expiresAtMs) {
    }

    private record MfaChallengeEntry(Long userId, long expiresAtMs) {
    }
}
