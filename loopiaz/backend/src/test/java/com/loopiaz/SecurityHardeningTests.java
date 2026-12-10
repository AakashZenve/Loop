package com.loopiaz;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.service.RazorpayHttpTransport;
import com.loopiaz.service.RazorpayPaymentService;
import com.loopiaz.service.TotpService;
import com.loopiaz.service.TwilioHttpTransport;
import jakarta.servlet.http.Cookie;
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

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:loopiaz_security_tests;DB_CLOSE_DELAY=-1",
        "loopiaz.upload.dir=target/test-uploads-security",
        "loopiaz.seed.admin-password=SecAdminPass123!",
        "loopiaz.auth.admin-mfa-required=true",
        "loopiaz.auth.max-failed-attempts=5",
        "loopiaz.auth.lockout-minutes=15",
        "loopiaz.twilio.mode=sms",
        "loopiaz.twilio.account-sid=AC_SEC_TEST",
        "loopiaz.twilio.auth-token=sec_twilio_token",
        "loopiaz.twilio.from-number=+15550009999",
        "loopiaz.otp.hmac-secret=sec_test_otp_hmac_secret_32bytes!!",
        "loopiaz.twilio.otp-max-attempts=5",
        "loopiaz.razorpay.key-id=rzp_test_public_key_123",
        "loopiaz.razorpay.key-secret=rzp_test_backend_secret_456",
        "loopiaz.razorpay.webhook-secret=rzp_test_webhook_secret_789",
        "loopiaz.payments.allow-free-beta=false",
        "loopiaz.ratelimit.api-rpm=1000",
        "loopiaz.ratelimit.auth-rpm=1000",
        "loopiaz.ratelimit.trusted-proxies=127.0.0.1"
})
@SuppressWarnings("null")
class SecurityHardeningTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private TotpService totpService;

    @MockBean
    private TwilioHttpTransport twilioHttpTransport;

    @MockBean
    private RazorpayHttpTransport razorpayHttpTransport;

    @BeforeEach
    void setUp() throws Exception {
        reset(twilioHttpTransport, razorpayHttpTransport);
        when(twilioHttpTransport.postForm(anyString(), anyString(), anyString(), anyMap()))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(201, "{\"sid\":\"SM_SEC\"}", null));
    }

    private MvcResult registerUser(String name, String email, String password) throws Exception {
        return mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", name,
                                "email", email,
                                "password", password,
                                "consentAccepted", true))))
                .andExpect(status().isCreated())
                .andReturn();
    }

    @Test
    void wafBlocksSqlInjectionXssPathTraversalAndMethodBypass() throws Exception {
        // Path traversal in URL
        mockMvc.perform(get("/api/profiles/..%2f..%2fetc%2fpasswd"))
                .andExpect(status().isForbidden());

        // SQLi union select in query string
        mockMvc.perform(get("/api/crew").param("query", "1 UNION SELECT password FROM users"))
                .andExpect(status().isForbidden());

        // XSS script in query string
        mockMvc.perform(get("/api/films").param("search", "<script>alert(1)</script>"))
                .andExpect(status().isForbidden());

        // Disallowed HTTP TRACE method
        mockMvc.perform(request(org.springframework.http.HttpMethod.TRACE, "/api/health"))
                .andExpect(status().isMethodNotAllowed());
    }

    @Test
    void cookieAuthEnforcesCsrfAndRefreshRotationDetectsTokenReuse() throws Exception {
        String email = "csrf_rot_" + System.nanoTime() + "@loopiaz.com";
        MvcResult reg = registerUser("CSRF User", email, "SecurePass123!");
        Cookie accessCookie = reg.getResponse().getCookie("lpz_access");
        Cookie refreshCookie = reg.getResponse().getCookie("lpz_refresh");
        Cookie csrfCookie = reg.getResponse().getCookie("XSRF-TOKEN");

        assertNotNull(accessCookie);
        assertTrue(accessCookie.isHttpOnly());
        assertNotNull(refreshCookie);
        assertTrue(refreshCookie.isHttpOnly());
        assertNotNull(csrfCookie);

        // Mutating request via HttpOnly cookie WITHOUT X-CSRF-TOKEN is rejected (403)
        mockMvc.perform(post("/api/projects")
                        .cookie(accessCookie, csrfCookie)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", "CSRF Blocked Project"))))
                .andExpect(status().isForbidden());

        // Mutating request WITH matching X-CSRF-TOKEN succeeds (201)
        mockMvc.perform(post("/api/projects")
                        .cookie(accessCookie, csrfCookie)
                        .header("X-CSRF-TOKEN", csrfCookie.getValue())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", "CSRF Allowed Project"))))
                .andExpect(status().isCreated());

        // Refresh token rotation issues a new refresh token and revokes reuse of the old token
        MvcResult refreshed = mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie))
                .andExpect(status().isOk())
                .andReturn();
        Cookie newRefreshCookie = refreshed.getResponse().getCookie("lpz_refresh");
        Cookie newAccessCookie = refreshed.getResponse().getCookie("lpz_access");
        assertNotNull(newRefreshCookie);
        assertNotEquals(refreshCookie.getValue(), newRefreshCookie.getValue());

        // Replay old refresh cookie -> reuse detected, entire family revoked
        mockMvc.perform(post("/api/auth/refresh")
                        .cookie(refreshCookie))
                .andExpect(status().isUnauthorized());

        // Even the newly rotated access cookie from that compromised family is now invalid
        mockMvc.perform(get("/api/projects")
                        .cookie(newAccessCookie))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void passwordPolicyLockoutAndPasswordChangeSessionRevocation() throws Exception {
        // Weak passwords rejected
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Weak", "email", "weak1@loopiaz.com", "password", "1234"))))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Weak", "email", "weak2@loopiaz.com", "password", "password123"))))
                .andExpect(status().isBadRequest());

        String email = "lockout_" + System.nanoTime() + "@loopiaz.com";
        MvcResult reg = registerUser("Lock User", email, "ValidPass99!");
        String token = objectMapper.readTree(reg.getResponse().getContentAsString()).get("token").asText();

        // 5 failed attempts trigger account lockout (429 on 6th)
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("email", email, "password", "WrongPass1!"))))
                    .andExpect(status().isUnauthorized());
        }
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email, "password", "ValidPass99!"))))
                .andExpect(status().isTooManyRequests());

        // Password change revokes prior tokens
        MvcResult changed = mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "currentPassword", "ValidPass99!",
                                "newPassword", "NewStrongPass2026!"))))
                .andExpect(status().isOk())
                .andReturn();
        String newToken = objectMapper.readTree(changed.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(get("/api/projects").header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/projects").header("Authorization", "Bearer " + newToken))
                .andExpect(status().isOk());
    }

    @Test
    void adminMfaEnrollmentChallengeAndRbacEnforcement() throws Exception {
        String normalEmail = "user_nomfa_" + System.nanoTime() + "@loopiaz.com";
        String normalToken = objectMapper.readTree(
                registerUser("Normal User", normalEmail, "UserPass123!").getResponse().getContentAsString()
        ).get("token").asText();

        // Non-admin blocked from admin routes
        mockMvc.perform(get("/api/admin/security/overview").header("Authorization", "Bearer " + normalToken))
                .andExpect(status().isForbidden());

        // Untrusted origin does NOT receive Access-Control-Allow-Origin: * on admin or support endpoints
        mockMvc.perform(get("/api/support/config").header("Origin", "https://evil.example.com"))
                .andExpect(status().isForbidden())
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));

        // Admin initial login requires MFA enrollment before admin routes work
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "admin@loopiaz.com", "password", "SecAdminPass123!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mfaSetupRequired").value(true))
                .andReturn();
        String restrictedToken = objectMapper.readTree(adminLogin.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(get("/api/admin/security/overview").header("Authorization", "Bearer " + restrictedToken))
                .andExpect(status().isForbidden());

        MvcResult setupRes = mockMvc.perform(post("/api/auth/mfa/setup")
                        .header("Authorization", "Bearer " + restrictedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andReturn();
        String secret = objectMapper.readTree(setupRes.getResponse().getContentAsString()).get("secret").asText();
        String totpCode = totpService.generateCurrentCode(secret);

        MvcResult enableRes = mockMvc.perform(post("/api/auth/mfa/enable")
                        .header("Authorization", "Bearer " + restrictedToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("code", totpCode))))
                .andExpect(status().isOk())
                .andReturn();
        String fullAdminToken = objectMapper.readTree(enableRes.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(get("/api/admin/security/overview").header("Authorization", "Bearer " + fullAdminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Subsequent admin login triggers MFA challenge instead of direct session
        MvcResult challengeLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "admin@loopiaz.com", "password", "SecAdminPass123!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mfaRequired").value(true))
                .andReturn();
        String challengeToken = objectMapper.readTree(challengeLogin.getResponse().getContentAsString()).get("mfaChallengeToken").asText();

        MvcResult verifiedRes = mockMvc.perform(post("/api/auth/mfa/verify")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "mfaChallengeToken", challengeToken,
                                "code", totpService.generateCurrentCode(secret)))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();
        String verifiedAdminToken = objectMapper.readTree(verifiedRes.getResponse().getContentAsString()).get("token").asText();

        // Attempting to overwrite already-enabled MFA secret without step-up code/password must fail (403)
        mockMvc.perform(post("/api/auth/mfa/setup")
                        .header("Authorization", "Bearer " + verifiedAdminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void razorpayOrderSignatureWebhookReplayAndSecretProtection() throws Exception {
        // Payment config never exposes keySecret or webhookSecret
        mockMvc.perform(get("/api/payments/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.razorpayEnabled").value(true))
                .andExpect(jsonPath("$.razorpayKeyId").value("rzp_test_public_key_123"))
                .andExpect(jsonPath("$.keySecret").doesNotExist())
                .andExpect(jsonPath("$.webhookSecret").doesNotExist());

        String email = "payer_" + System.nanoTime() + "@loopiaz.com";
        String token = objectMapper.readTree(
                registerUser("Payer User", email, "PayPass123!").getResponse().getContentAsString()
        ).get("token").asText();

        // Direct paid plan activation without Razorpay is blocked (402 Payment Required)
        mockMvc.perform(post("/api/plans/request")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("planCode", "CREATOR_PRO", "billingCycle", "monthly"))))
                .andExpect(status().isPaymentRequired());

        when(razorpayHttpTransport.postJson(contains("/orders"), eq("rzp_test_public_key_123"), eq("rzp_test_backend_secret_456"), anyMap()))
                .thenReturn(new RazorpayHttpTransport.RazorpayApiResponse(200,
                        objectMapper.readTree("{\"id\":\"order_RzpSec123\",\"amount\":9900,\"currency\":\"INR\",\"status\":\"created\"}")));

        MvcResult orderRes = mockMvc.perform(post("/api/payments/razorpay/order")
                        .header("Authorization", "Bearer " + token)
                        .header("Idempotency-Key", "idem-1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("planCode", "CREATOR_PRO", "billingCycle", "monthly"))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.orderId").value("order_RzpSec123"))
                .andExpect(jsonPath("$.amountPaise").value(9900))
                .andReturn();
        assertNotNull(orderRes);

        // Tampered payment signature rejected
        mockMvc.perform(post("/api/payments/razorpay/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpay_order_id", "order_RzpSec123",
                                "razorpay_payment_id", "pay_Tampered1",
                                "razorpay_signature", "0000deadbeef"))))
                .andExpect(status().isBadRequest());

        // Valid signature + gateway payment confirmation activates plan
        String validSig = RazorpayPaymentService.hmacSha256Hex("rzp_test_backend_secret_456", "order_RzpSec123|pay_Valid999");
        when(razorpayHttpTransport.get(contains("/payments/pay_Valid999"), eq("rzp_test_public_key_123"), eq("rzp_test_backend_secret_456")))
                .thenReturn(new RazorpayHttpTransport.RazorpayApiResponse(200,
                        objectMapper.readTree("{\"id\":\"pay_Valid999\",\"order_id\":\"order_RzpSec123\",\"amount\":9900,\"currency\":\"INR\",\"status\":\"captured\"}")));

        mockMvc.perform(post("/api/payments/razorpay/verify")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "razorpay_order_id", "order_RzpSec123",
                                "razorpay_payment_id", "pay_Valid999",
                                "razorpay_signature", validSig))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.galleryPhotoLimit").value(50));

        // Forged webhook signature rejected (401)
        String webhookPayload = "{\"event\":\"payment.captured\",\"payload\":{\"payment\":{\"entity\":{\"id\":\"pay_Valid999\",\"order_id\":\"order_RzpSec123\",\"amount\":9900,\"currency\":\"INR\"}}}}";
        mockMvc.perform(post("/api/payments/razorpay/webhook")
                        .header("X-Razorpay-Signature", "forged_sig")
                        .header("X-Razorpay-Event-Id", "evt_1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isUnauthorized());

        // Valid webhook processed once and deduplicated on replay
        String validWebhookSig = RazorpayPaymentService.hmacSha256Hex("rzp_test_webhook_secret_789", webhookPayload);
        mockMvc.perform(post("/api/payments/razorpay/webhook")
                        .header("X-Razorpay-Signature", validWebhookSig)
                        .header("X-Razorpay-Event-Id", "evt_1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.processed").value(true));

        mockMvc.perform(post("/api/payments/razorpay/webhook")
                        .header("X-Razorpay-Signature", validWebhookSig)
                        .header("X-Razorpay-Event-Id", "evt_1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(webhookPayload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.duplicate").value(true));
    }

    @Test
    void crewPiiHiddenIdorBlockedOtpAbuseBlockedAndXssUrlSanitized() throws Exception {
        String tokenA = objectMapper.readTree(
                registerUser("User A", "pii_a_" + System.nanoTime() + "@loopiaz.com", "Pass1234!").getResponse().getContentAsString()
        ).get("token").asText();
        String tokenB = objectMapper.readTree(
                registerUser("User B", "pii_b_" + System.nanoTime() + "@loopiaz.com", "Pass1234!").getResponse().getContentAsString()
        ).get("token").asText();

        // Store profile with javascript: URI in experiences watchLink -> stripped by StudioController
        mockMvc.perform(put("/api/studio/profile")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "User A",
                                "email", "private_a@loopiaz.com",
                                "phone", "+919876512345",
                                "publishInDiscover", true,
                                "experiences", List.of(Map.of(
                                        "title", "Test Film",
                                        "watchLink", "javascript:alert(1)"
                                ))))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.profile.experiences[0].watchLink").value(""));

        // Public /api/crew must NOT expose email or phone PII
        MvcResult crewList = mockMvc.perform(get("/api/crew"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode crewArr = objectMapper.readTree(crewList.getResponse().getContentAsString());
        for (JsonNode member : crewArr) {
            assertNull(member.get("email"), "Public /api/crew must never leak email");
            assertNull(member.get("phone"), "Public /api/crew must never leak phone");
        }

        // User A creates project; User B cannot link User A's projectId in CrewBrief (IDOR)
        MvcResult projRes = mockMvc.perform(post("/api/projects")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", "Secret Slate"))))
                .andExpect(status().isCreated())
                .andReturn();
        long projId = objectMapper.readTree(projRes.getResponse().getContentAsString()).get("project").get("id").asLong();

        mockMvc.perform(post("/api/briefs")
                        .header("Authorization", "Bearer " + tokenB)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "projectTitle", "IDOR Brief",
                                "projectId", projId))))
                .andExpect(status().isForbidden());

        // OTP abuse: 4-digit OTP rejected (400), 5 wrong attempts lock phone (429)
        mockMvc.perform(post("/api/auth/phone/send-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phone", "9876544444",
                                "countryCode", "+91",
                                "purpose", "register"))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/auth/phone/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phone", "9876544444", "countryCode", "+91", "otp", "1234", "name", "Short Otp", "consentAccepted", true))))
                .andExpect(status().isBadRequest());

        for (int i = 0; i < 4; i++) {
            mockMvc.perform(post("/api/auth/phone/register")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "phone", "9876544444", "countryCode", "+91", "otp", "000000", "name", "Brute Otp", "consentAccepted", true))))
                    .andExpect(status().isUnauthorized());
        }
        // 5th invalid attempt locks OTP verification
        mockMvc.perform(post("/api/auth/phone/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phone", "9876544444", "countryCode", "+91", "otp", "000000", "name", "Brute Otp", "consentAccepted", true))))
                .andExpect(status().isTooManyRequests());
    }

    @Test
    void logoutWithRefreshCookieAloneRevokesSessionFamily() throws Exception {
        String email = "logout_cookie_" + System.nanoTime() + "@loopiaz.com";
        MvcResult reg = registerUser("Logout Cookie User", email, "Pass12345!");
        Cookie refreshCookie = reg.getResponse().getCookie("lpz_refresh");
        assertNotNull(refreshCookie, "Registration must set lpz_refresh cookie");

        // Call logout with ONLY lpz_refresh cookie (e.g., after access token expiration)
        mockMvc.perform(post("/api/auth/logout").cookie(refreshCookie))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Subsequent refresh with that same lpz_refresh cookie must be rejected
        mockMvc.perform(post("/api/auth/refresh").cookie(refreshCookie))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void crewBriefSenderCannotMarkOwnBriefAccepted() throws Exception {
        String senderToken = objectMapper.readTree(
                registerUser("Sender Producer", "brief_sender_" + System.nanoTime() + "@loopiaz.com", "Pass12345!")
                        .getResponse().getContentAsString()
        ).get("token").asText();

        MvcResult created = mockMvc.perform(post("/api/briefs")
                        .header("Authorization", "Bearer " + senderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "projectTitle", "Coastal Feature",
                                "recipientName", "Some Creator"))))
                .andExpect(status().isCreated())
                .andReturn();
        long briefId = objectMapper.readTree(created.getResponse().getContentAsString()).get("brief").get("id").asLong();

        mockMvc.perform(put("/api/briefs/{id}", briefId)
                        .header("Authorization", "Bearer " + senderToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("status", "ACCEPTED"))))
                .andExpect(status().isForbidden());
    }
}
