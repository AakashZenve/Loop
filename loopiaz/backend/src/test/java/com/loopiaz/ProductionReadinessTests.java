package com.loopiaz;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:loopiaz_prod_test;DB_CLOSE_DELAY=-1",
        "loopiaz.upload.dir=target/test-uploads",
        "loopiaz.seed.demo-data=true",
        "loopiaz.ratelimit.api-rpm=10000",
        "loopiaz.ratelimit.auth-rpm=1000"
})
@SuppressWarnings("null")
class ProductionReadinessTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Test
    void healthReadinessAndSecurityHeaders() throws Exception {
        mockMvc.perform(get("/api/health/ready"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("READY"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().exists("X-Instance-Id"));
    }

    @Test
    void paginatedCrewAndCachedCatalogEndpoints() throws Exception {
        mockMvc.perform(get("/api/crew?page=0&size=5"))
                .andExpect(status().isOk())
                .andExpect(header().exists("X-Total-Count"))
                .andExpect(header().exists("X-Total-Pages"));

        MvcResult cursorPage = mockMvc.perform(get("/api/crew?cursor=0&size=3"))
                .andExpect(status().isOk())
                .andExpect(header().exists("X-Next-Cursor"))
                .andReturn();
        String nextCursor = cursorPage.getResponse().getHeader("X-Next-Cursor");
        assertNotNull(nextCursor);
        mockMvc.perform(get("/api/crew?cursor=" + nextCursor + "&size=3"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/departments")).andExpect(status().isOk());
        mockMvc.perform(get("/api/crafts")).andExpect(status().isOk());
        mockMvc.perform(get("/api/stats")).andExpect(status().isOk());
    }

    @Test
    void bcryptPasswordHashingAndTokenAuth() throws Exception {
        String email = "scale_test_" + System.currentTimeMillis() + "@loopiaz.com";
        MvcResult reg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Scale Tester",
                                "email", email,
                                "password", "StrongPass123!",
                                "consentAccepted", true))))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode regJson = objectMapper.readTree(reg.getResponse().getContentAsString());
        assertNotNull(regJson.get("token").asText());

        // Login with newly BCrypt-hashed password
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "StrongPass123!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void concurrentThroughputAndLatencyBenchmark() throws Exception {
        int threads = 16;
        int requestsPerThread = 50;
        int totalRequests = threads * requestsPerThread;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch latch = new CountDownLatch(threads);
        List<Long> latenciesNs = Collections.synchronizedList(new ArrayList<>(totalRequests));
        AtomicInteger failures = new AtomicInteger(0);
        String[] endpoints = {"/api/departments", "/api/crafts", "/api/stats", "/api/crew?page=0&size=24"};

        // Warmup caches
        for (String ep : endpoints) {
            mockMvc.perform(get(ep)).andExpect(status().isOk());
        }

        long startWall = System.nanoTime();
        for (int t = 0; t < threads; t++) {
            final int tid = t;
            pool.submit(() -> {
                try {
                    for (int i = 0; i < requestsPerThread; i++) {
                        String ep = endpoints[(tid + i) % endpoints.length];
                        long t0 = System.nanoTime();
                        int status = mockMvc.perform(get(ep)).andReturn().getResponse().getStatus();
                        latenciesNs.add(System.nanoTime() - t0);
                        if (status != 200) {
                            failures.incrementAndGet();
                        }
                    }
                } catch (Exception e) {
                    failures.incrementAndGet();
                } finally {
                    latch.countDown();
                }
            });
        }
        latch.await();
        long wallMs = (System.nanoTime() - startWall) / 1_000_000;
        pool.shutdown();

        Collections.sort(latenciesNs);
        double p50Ms = latenciesNs.get((int) (latenciesNs.size() * 0.50)) / 1_000_000.0;
        double p95Ms = latenciesNs.get((int) (latenciesNs.size() * 0.95)) / 1_000_000.0;
        double p99Ms = latenciesNs.get((int) (latenciesNs.size() * 0.99)) / 1_000_000.0;
        double rps = totalRequests / Math.max(0.001, wallMs / 1000.0);

        System.out.printf("BENCHMARK_RESULT total=%d wallMs=%d rps=%.1f failures=%d p50=%.2fms p95=%.2fms p99=%.2fms%n",
                totalRequests, wallMs, rps, failures.get(), p50Ms, p95Ms, p99Ms);

        assertEquals(0, failures.get());
        assertTrue(p95Ms < 500.0, "p95 latency should be under 500ms");
        assertTrue(p99Ms < 1000.0, "p99 latency should be under 1000ms");
    }
}
