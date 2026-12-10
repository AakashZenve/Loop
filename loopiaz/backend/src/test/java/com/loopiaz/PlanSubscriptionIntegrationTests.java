package com.loopiaz;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.model.PlanRequest;
import com.loopiaz.model.User;
import com.loopiaz.repository.PlanRequestRepository;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.PlanService;
import com.loopiaz.service.RazorpayHttpTransport;
import com.loopiaz.service.RazorpayPaymentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@SuppressWarnings("null")
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:loopiaz_plans_test;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.flyway.enabled=false",
        "loopiaz.mail.mode=staging",
        "loopiaz.razorpay.key-id=rzp_test_key",
        "loopiaz.razorpay.key-secret=rzp_test_secret",
        "loopiaz.razorpay.webhook-secret=rzp_test_webhook",
        "loopiaz.payments.allow-free-beta=false",
        "loopiaz.ratelimit.enabled=false",
        "loopiaz.seed.enabled=false"
})
class PlanSubscriptionIntegrationTests {

    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private UserRepository userRepository;
    @Autowired private PlanRequestRepository planRequestRepository;
    @Autowired private PlanService planService;

    @MockBean private RazorpayHttpTransport razorpayHttpTransport;

    @BeforeEach
    void setup() {
        planRequestRepository.deleteAll();
        userRepository.deleteAll();
    }

    private String registerAndGetToken(String email) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Test Creator",
                                "email", email,
                                "password", "StrongPass123!"
                        ))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString()).get("token").asText();
    }

    private void activatePaidPlan(String token, String planCode, String billingCycle, long expectedPaise, String orderId, String paymentId) throws Exception {
        when(razorpayHttpTransport.postJson(contains("/orders"), eq("rzp_test_key"), eq("rzp_test_secret"), anyMap()))
                .thenReturn(new RazorpayHttpTransport.RazorpayApiResponse(200,
                        objectMapper.readTree("{\"id\":\"" + orderId + "\",\"amount\":" + expectedPaise + ",\"currency\":\"INR\",\"status\":\"created\"}")));

        mockMvc.perform(post("/api/payments/razorpay/order")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("planCode", planCode, "billingCycle", billingCycle))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.orderId").value(orderId))
                .andExpect(jsonPath("$.amountPaise").value(expectedPaise));

        String sig = RazorpayPaymentService.hmacSha256Hex("rzp_test_secret", orderId + "|" + paymentId);
        when(razorpayHttpTransport.get(contains("/payments/" + paymentId), eq("rzp_test_key"), eq("rzp_test_secret")))
                .thenReturn(new RazorpayHttpTransport.RazorpayApiResponse(200,
                        objectMapper.readTree("{\"id\":\"" + paymentId + "\",\"order_id\":\"" + orderId + "\",\"amount\":" + expectedPaise + ",\"currency\":\"INR\",\"status\":\"captured\"}")));

        mockMvc.perform(post("/api/payments/razorpay/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpay_order_id", orderId,
                                "razorpay_payment_id", paymentId,
                                "razorpay_signature", sig
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));
    }

    @Test
    void freePageAndCreatorProPlansUnlockFeaturesAndGateProperly() throws Exception {
        String token = registerAndGetToken("creator1@example.com");

        // 1. Free Page activation
        mockMvc.perform(post("/api/plans/request")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("planCode", "FREE_PAGE"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.galleryPhotoLimit").value(5))
                .andExpect(jsonPath("$.entitlements.customProfileLink").value(false));

        // Analytics blocked on Free Page
        mockMvc.perform(get("/api/studio/analytics")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.upgradeRequired").value(true));

        // 2. Creator Pro ₹99 monthly
        activatePaidPlan(token, "CREATOR_PRO", "monthly", 9900L, "order_pro_1m", "pay_pro_1m");

        mockMvc.perform(get("/api/studio/analytics")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.analytics.priorityInSearch").value(true))
                .andExpect(jsonPath("$.analytics.galleryLimit").value(50));

        // Duplicate callback is idempotent
        String sig = RazorpayPaymentService.hmacSha256Hex("rzp_test_secret", "order_pro_1m|pay_pro_1m");
        mockMvc.perform(post("/api/payments/razorpay/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpay_order_id", "order_pro_1m",
                                "razorpay_payment_id", "pay_pro_1m",
                                "razorpay_signature", sig
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.idempotent").value(true));

        // 3. Creator Pro ₹199 for 3 months (on fresh user)
        String token3m = registerAndGetToken("creator3m@example.com");
        activatePaidPlan(token3m, "CREATOR_PRO", "threeMonths", 19900L, "order_pro_3m", "pay_pro_3m");
    }

    @Test
    void setupServiceOneTimeAndThreeMonthsActivateAutomatically() throws Exception {
        // 4. Setup Service ₹999 one-time
        String token1 = registerAndGetToken("setup1@example.com");
        activatePaidPlan(token1, "SETUP_SERVICE", "one_time", 99900L, "order_setup_999", "pay_setup_999");

        mockMvc.perform(get("/api/plans").header("Authorization", "Bearer " + token1))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entitlements.setupServiceActive").value(true))
                .andExpect(jsonPath("$.entitlements.setupServiceType").value("one_time"));

        // 5. Setup Service ₹199 for 3 months
        String token2 = registerAndGetToken("setup2@example.com");
        activatePaidPlan(token2, "SETUP_SERVICE", "threeMonths", 19900L, "order_setup_199", "pay_setup_199");

        mockMvc.perform(get("/api/plans").header("Authorization", "Bearer " + token2))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entitlements.setupServiceActive").value(true))
                .andExpect(jsonPath("$.entitlements.setupServiceType").value("threeMonths"));
    }

    @Test
    void productionWorkspacePlansUnlockWorkspaceFeaturesAndHandleExpiryAndRenewal() throws Exception {
        String token = registerAndGetToken("workspace@example.com");

        // Locked before purchase
        mockMvc.perform(post("/api/workspace/shortlists")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("candidateName", "Asha Rao"))))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.upgradeRequired").value(true));

        // 6. Production Workspace ₹2,999 monthly
        activatePaidPlan(token, "PRODUCTION_WORKSPACE", "monthly", 299900L, "order_ws_1m", "pay_ws_1m");

        mockMvc.perform(post("/api/workspace/shortlists")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("candidateName", "Asha Rao", "candidateRole", "DOP"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.item.candidateName").value("Asha Rao"));

        mockMvc.perform(post("/api/workspace/notes")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", "Schedule", "content", "Shoot starts Monday"))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/workspace/teammates")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "producer@example.com", "role", "Producer"))))
                .andExpect(status().isCreated());

        mockMvc.perform(post("/api/workspace/review-links")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", "Director Cut Review"))))
                .andExpect(status().isCreated());

        // Simulate expiry
        User user = userRepository.findByEmail("workspace@example.com").orElseThrow();
        List<PlanRequest> active = planRequestRepository.findByUserIdAndStatus(user.getId(), "ACTIVE");
        for (PlanRequest pr : active) {
            pr.setExpiresAt(Instant.now().minus(1, ChronoUnit.DAYS));
            planRequestRepository.save(pr);
        }
        planService.processExpiringAndExpiredSubscriptions();

        // Features disabled after expiry, but data retained
        mockMvc.perform(post("/api/workspace/shortlists")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("candidateName", "Blocked"))))
                .andExpect(status().isForbidden());

        // 7. Renew with Production Workspace ₹4,999 for 3 months
        activatePaidPlan(token, "PRODUCTION_WORKSPACE", "threeMonths", 499900L, "order_ws_3m", "pay_ws_3m");

        mockMvc.perform(get("/api/workspace/features")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unlocked").value(true))
                .andExpect(jsonPath("$.shortlists.length()").value(1));
    }
}
