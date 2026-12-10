package com.loopiaz.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnClass;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.cache.annotation.CachingConfigurer;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.cache.concurrent.ConcurrentMapCacheManager;
import org.springframework.cache.interceptor.CacheErrorHandler;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.redis.cache.RedisCacheConfiguration;
import org.springframework.data.redis.cache.RedisCacheManager;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.serializer.GenericJackson2JsonRedisSerializer;
import org.springframework.data.redis.serializer.RedisSerializationContext;
import org.springframework.lang.NonNull;
import org.springframework.lang.Nullable;

import java.time.Duration;
import java.util.Map;
import java.util.Objects;

/**
 * Configures distributed Redis caching in production (with per-cache TTLs)
 * and falls back to ConcurrentMapCacheManager locally. Includes a resilient
 * CacheErrorHandler so Redis outages degrade gracefully to DB queries.
 */
@Configuration
@EnableCaching
public class CacheConfig implements CachingConfigurer {

    private static final Logger log = LoggerFactory.getLogger(CacheConfig.class);

    private static @NonNull Duration seconds(long value) {
        return Objects.requireNonNull(Duration.ofSeconds(value));
    }

    private static @NonNull Duration minutes(long value) {
        return Objects.requireNonNull(Duration.ofMinutes(value));
    }

    private static @NonNull Duration hours(long value) {
        return Objects.requireNonNull(Duration.ofHours(value));
    }

    @Configuration(proxyBeanMethods = false)
    @ConditionalOnProperty(name = "spring.cache.type", havingValue = "redis")
    @ConditionalOnClass(name = {
            "org.springframework.data.redis.connection.RedisConnectionFactory",
            "org.springframework.data.redis.serializer.RedisSerializer"
    })
    static class RedisCacheManagerConfiguration {

        @Bean
        public CacheManager redisCacheManager(@NonNull RedisConnectionFactory connectionFactory) {
            RedisCacheConfiguration defaultConfig = RedisCacheConfiguration.defaultCacheConfig()
                    .entryTtl(minutes(2))
                    .disableCachingNullValues()
                    .serializeValuesWith(RedisSerializationContext.SerializationPair
                            .fromSerializer(new GenericJackson2JsonRedisSerializer()));

            Map<String, RedisCacheConfiguration> cacheConfigs = Objects.requireNonNull(Map.of(
                    "stats", defaultConfig.entryTtl(seconds(30)),
                    "departments", defaultConfig.entryTtl(hours(1)),
                    "crafts", defaultConfig.entryTtl(hours(1)),
                    "filmiaz", defaultConfig.entryTtl(minutes(10)),
                    "featuredCrew", defaultConfig.entryTtl(minutes(2)),
                    "crewSearch", defaultConfig.entryTtl(seconds(60))
            ));

            return RedisCacheManager.builder(Objects.requireNonNull(connectionFactory))
                    .cacheDefaults(defaultConfig)
                    .withInitialCacheConfigurations(cacheConfigs)
                    .build();
        }
    }

    @Bean
    @ConditionalOnProperty(name = "spring.cache.type", havingValue = "simple", matchIfMissing = true)
    public CacheManager simpleCacheManager() {
        return new ConcurrentMapCacheManager(
                "stats", "departments", "crafts", "filmiaz", "featuredCrew", "crewSearch"
        );
    }

    @Override
    public CacheErrorHandler errorHandler() {
        return new CacheErrorHandler() {
            @Override
            public void handleCacheGetError(@NonNull RuntimeException ex, @NonNull Cache cache, @NonNull Object key) {
                log.warn("Cache GET error on {}[{}], degrading to DB: {}", cache.getName(), key, ex.getMessage());
            }

            @Override
            public void handleCachePutError(@NonNull RuntimeException ex, @NonNull Cache cache, @NonNull Object key, @Nullable Object value) {
                log.warn("Cache PUT error on {}[{}]: {}", cache.getName(), key, ex.getMessage());
            }

            @Override
            public void handleCacheEvictError(@NonNull RuntimeException ex, @NonNull Cache cache, @NonNull Object key) {
                log.warn("Cache EVICT error on {}[{}]: {}", cache.getName(), key, ex.getMessage());
            }

            @Override
            public void handleCacheClearError(@NonNull RuntimeException ex, @NonNull Cache cache) {
                log.warn("Cache CLEAR error on {}: {}", cache.getName(), ex.getMessage());
            }
        };
    }
}
