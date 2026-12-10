package com.loopiaz.service;

import com.loopiaz.model.Craft;
import com.loopiaz.model.CrewMember;
import com.loopiaz.model.Department;
import com.loopiaz.model.FilmiazProfile;
import com.loopiaz.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.cache.annotation.CacheEvict;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Caches read-heavy public catalog & stats data in Redis (prod) or in-memory (local)
 * with both per-JVM synchronization (sync = true) and cross-pod Redis SETNX stampede
 * protection when Redis is active.
 */
@Service
public class CatalogCacheService {

    private final DepartmentRepository departmentRepository;
    private final CraftRepository craftRepository;
    private final CrewMemberRepository crewMemberRepository;
    private final FilmiazProfileRepository filmiazProfileRepository;
    private final CastingCallRepository castingCallRepository;
    private final UserRepository userRepository;
    private final StringRedisTemplate redisTemplate;

    public CatalogCacheService(
            DepartmentRepository departmentRepository,
            CraftRepository craftRepository,
            CrewMemberRepository crewMemberRepository,
            FilmiazProfileRepository filmiazProfileRepository,
            CastingCallRepository castingCallRepository,
            UserRepository userRepository,
            @Autowired(required = false) StringRedisTemplate redisTemplate) {
        this.departmentRepository = departmentRepository;
        this.craftRepository = craftRepository;
        this.crewMemberRepository = crewMemberRepository;
        this.filmiazProfileRepository = filmiazProfileRepository;
        this.castingCallRepository = castingCallRepository;
        this.userRepository = userRepository;
        this.redisTemplate = redisTemplate;
    }

    @Cacheable(value = "departments", sync = true)
    public List<Department> getAllDepartments() {
        return withDistributedLock("departments", departmentRepository::findByActiveTrueOrderByOrderIndexAsc);
    }

    @Cacheable(value = "crafts", sync = true)
    public List<Craft> getAllCrafts() {
        return withDistributedLock("crafts", craftRepository::findAllByOrderByOrderIndexAsc);
    }

    @Cacheable(value = "filmiaz", sync = true)
    public List<FilmiazProfile> getAllFilmiazProfiles() {
        return withDistributedLock("filmiaz", filmiazProfileRepository::findAllByOrderByOrderIndexAsc);
    }

    @Cacheable(value = "featuredCrew", sync = true)
    public List<CrewMember> getFeaturedCrew() {
        return withDistributedLock("featuredCrew", crewMemberRepository::findByFeaturedTrue);
    }

    @Cacheable(value = "stats", sync = true)
    public Map<String, Object> getPlatformStats() {
        return withDistributedLock("stats", () -> {
            Map<String, Object> stats = new HashMap<>();
            stats.put("totalDepartments", departmentRepository.count());
            stats.put("totalCrafts", craftRepository.count());
            stats.put("activeCrewMembers", crewMemberRepository.count());
            stats.put("filmiazLegends", filmiazProfileRepository.count());
            stats.put("openCastingCalls", castingCallRepository.count());
            stats.put("registeredUsers", userRepository.count());
            return stats;
        });
    }

    @CacheEvict(value = {"stats", "featuredCrew", "crewSearch"}, allEntries = true)
    public void evictCrewAndStats() {
        // Handled by @CacheEvict
    }

    private <T> T withDistributedLock(String key, Supplier<T> loader) {
        if (redisTemplate == null) {
            return loader.get();
        }
        String lockKey = "loopiaz:cache:lock:" + key;
        String lockToken = Objects.requireNonNull(UUID.randomUUID().toString());
        Duration lockTtl = Objects.requireNonNull(Duration.ofSeconds(3));
        boolean acquired = false;
        try {
            acquired = Boolean.TRUE.equals(
                    redisTemplate.opsForValue().setIfAbsent(lockKey, lockToken, lockTtl)
            );
            if (!acquired) {
                Thread.sleep(50);
            }
        } catch (Exception ignored) {
            // Graceful fallback to direct DB load
        }
        try {
            return loader.get();
        } finally {
            if (acquired) {
                try {
                    if (lockToken.equals(redisTemplate.opsForValue().get(lockKey))) {
                        redisTemplate.delete(lockKey);
                    }
                } catch (Exception ignored) {
                }
            }
        }
    }
}
