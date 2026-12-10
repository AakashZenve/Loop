package com.loopiaz;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.model.User;
import com.loopiaz.model.UserConsent;
import com.loopiaz.repository.UserConsentRepository;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.TotpService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:loopiaz_privacy_tests;DB_CLOSE_DELAY=-1",
        "loopiaz.upload.dir=target/test-uploads-privacy",
        "loopiaz.mail.mode=staging",
        "loopiaz.seed.admin-password=PrivacyAdminPass123!",
        "loopiaz.auth.admin-mfa-required=true",
        "loopiaz.ratelimit.api-rpm=1000",
        "loopiaz.ratelimit.auth-rpm=1000"
})
@SuppressWarnings("null")
class PrivacyConsentIntegrationTests {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private UserConsentRepository userConsentRepository;

    @Autowired
    private AuthService authService;

    @Autowired
    private TotpService totpService;

    @Test
    void registrationWithoutConsentIsRejectedForEmailAndPhone() throws Exception {
        String email = "noconsent_" + System.nanoTime() + "@loopiaz.com";

        // 1 & 3. Missing consentAccepted
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "No Consent",
                                "email", email,
                                "password", "StrongPass123!"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        // consentAccepted: false
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "No Consent",
                                "email", email,
                                "password", "StrongPass123!",
                                "consentAccepted", false))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));

        assertTrue(userRepository.findByEmail(email).isEmpty());

        // Phone registration without consent
        mockMvc.perform(post("/api/auth/phone/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phone", "9876511111",
                                "countryCode", "+91",
                                "otp", "123456",
                                "name", "Phone No Consent"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false));
    }

    @Test
    void registrationWithConsentRecordsTimestampAndPolicyVersion() throws Exception {
        String email = "withconsent_" + System.nanoTime() + "@loopiaz.com";

        MvcResult policiesRes = mockMvc.perform(get("/api/privacy/policies/current"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode policiesJson = objectMapper.readTree(policiesRes.getResponse().getContentAsString()).get("policies");
        String activePrivacyVer = policiesJson.get("PRIVACY_POLICY").get("version").asText();
        String activeTermsVer = policiesJson.get("TERMS_AND_CONDITIONS").get("version").asText();

        MvcResult res = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Consent User",
                                "email", email,
                                "password", "StrongPass123!",
                                "consentAccepted", true,
                                "privacyPolicyVersion", activePrivacyVer,
                                "termsVersion", activeTermsVer))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.user.consentRequired").value(false))
                .andExpect(jsonPath("$.user.consentStatus").value("ACCEPTED"))
                .andExpect(jsonPath("$.user.acceptedPrivacyPolicyVersion").value(activePrivacyVer))
                .andExpect(jsonPath("$.user.acceptedTermsVersion").value(activeTermsVer))
                .andReturn();

        JsonNode json = objectMapper.readTree(res.getResponse().getContentAsString());
        long userId = json.get("user").get("id").asLong();

        // 4 & 5. Verify consent timestamp and policy version in database
        List<UserConsent> consents = userConsentRepository.findByUserIdOrderByConsentTimestampDesc(userId);
        assertEquals(1, consents.size());
        UserConsent recorded = consents.get(0);
        assertEquals("ACCEPTED", recorded.getConsentStatus());
        assertEquals(activePrivacyVer, recorded.getPrivacyPolicyVersion());
        assertEquals(activeTermsVer, recorded.getTermsVersion());
        assertNotNull(recorded.getConsentTimestamp());
        assertNotNull(recorded.getConsentId());
    }

    @Test
    void existingUsersRequireConsentAndCannotBeAutoAccepted() throws Exception {
        String email = "legacy_" + System.nanoTime() + "@loopiaz.com";
        User legacy = new User("Legacy Filmmaker", email, authService.hashPassword("LegacyPass123!"),
                "Director", "Direction", null);
        legacy = userRepository.save(legacy);

        // 6. Login as legacy user with no consent record -> consentRequired must be true
        MvcResult loginRes = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "LegacyPass123!"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.consentRequired").value(true))
                .andExpect(jsonPath("$.user.consentStatus").value("PENDING_CONSENT"))
                .andReturn();

        String token = objectMapper.readTree(loginRes.getResponse().getContentAsString()).get("token").asText();
        assertTrue(userConsentRepository.findByUserIdOrderByConsentTimestampDesc(legacy.getId()).isEmpty());

        // Accept consent explicitly
        mockMvc.perform(post("/api/privacy/consent/accept")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "consentAccepted", true,
                                "source", "WEB_POLICY_UPDATE_MODAL"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.consentRequired").value(false))
                .andExpect(jsonPath("$.user.consentStatus").value("ACCEPTED"));
    }

    @Test
    void unauthorizedAndCrossUserConsentAccessAreBlocked() throws Exception {
        // 8. Unauthenticated access rejected
        mockMvc.perform(get("/api/privacy/me")).andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/admin/privacy/overview")).andExpect(status().isUnauthorized());

        String emailA = "usera_" + System.nanoTime() + "@loopiaz.com";
        String emailB = "userb_" + System.nanoTime() + "@loopiaz.com";

        MvcResult resA = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "User A", "email", emailA, "password", "StrongPass123!", "consentAccepted", true))))
                .andExpect(status().isCreated()).andReturn();
        MvcResult resB = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "User B", "email", emailB, "password", "StrongPass123!", "consentAccepted", true))))
                .andExpect(status().isCreated()).andReturn();

        JsonNode jsonA = objectMapper.readTree(resA.getResponse().getContentAsString());
        JsonNode jsonB = objectMapper.readTree(resB.getResponse().getContentAsString());
        String tokenA = jsonA.get("token").asText();
        long userIdB = jsonB.get("user").get("id").asLong();

        // 8. Non-admin cannot access admin privacy dashboard
        mockMvc.perform(get("/api/admin/privacy/overview")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());

        // 9. User A cannot view or modify User B's consent records
        mockMvc.perform(get("/api/privacy/users/" + userIdB + "/consents")
                        .header("Authorization", "Bearer " + tokenA))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/privacy/consent/accept")
                        .header("Authorization", "Bearer " + tokenA)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "userId", userIdB,
                                "consentAccepted", true))))
                .andExpect(status().isForbidden());
    }

    @Test
    void policyUpdatePreservesHistoryAndPrivacyRequestsAndClosureWork() throws Exception {
        // Register normal user
        String email = "updater_" + System.nanoTime() + "@loopiaz.com";
        MvcResult reg = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Updater", "email", email, "password", "StrongPass123!", "consentAccepted", true))))
                .andExpect(status().isCreated()).andReturn();
        JsonNode regJson = objectMapper.readTree(reg.getResponse().getContentAsString());
        String userToken = regJson.get("token").asText();
        long userId = regJson.get("user").get("id").asLong();

        // Authenticate admin with MFA
        MvcResult adminLogin = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", "admin@loopiaz.com",
                                "password", "PrivacyAdminPass123!"))))
                .andExpect(status().isOk()).andReturn();
        JsonNode adminLoginJson = objectMapper.readTree(adminLogin.getResponse().getContentAsString());
        String adminToken;
        if (adminLoginJson.has("mfaSetupRequired") && adminLoginJson.get("mfaSetupRequired").asBoolean()) {
            String restrictedToken = adminLoginJson.get("token").asText();
            MvcResult setupRes = mockMvc.perform(post("/api/auth/mfa/setup")
                            .header("Authorization", "Bearer " + restrictedToken))
                    .andExpect(status().isOk()).andReturn();
            String secret = objectMapper.readTree(setupRes.getResponse().getContentAsString()).get("secret").asText();
            String code = totpService.generateCurrentCode(secret);
            MvcResult enableRes = mockMvc.perform(post("/api/auth/mfa/enable")
                            .header("Authorization", "Bearer " + restrictedToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("code", code))))
                    .andExpect(status().isOk()).andReturn();
            adminToken = objectMapper.readTree(enableRes.getResponse().getContentAsString()).get("token").asText();
        } else {
            String challenge = adminLoginJson.get("mfaChallengeToken").asText();
            User admin = userRepository.findByEmail("admin@loopiaz.com").orElseThrow();
            String code = totpService.generateCurrentCode(admin.getMfaSecret());
            MvcResult verifyRes = mockMvc.perform(post("/api/auth/mfa/verify")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of("mfaChallengeToken", challenge, "code", code))))
                    .andExpect(status().isOk()).andReturn();
            adminToken = objectMapper.readTree(verifyRes.getResponse().getContentAsString()).get("token").asText();
        }

        // 7. Admin publishes material Privacy Policy v2.0.0
        mockMvc.perform(post("/api/admin/privacy/policies")
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "policyType", "PRIVACY_POLICY",
                                "version", "2.0.0",
                                "title", "Loopiaz Privacy Policy v2.0.0",
                                "summaryOfChanges", "Clarified retention schedule for studio portfolio items.",
                                "materialUpdate", true))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.policy.version").value("2.0.0"));

        // User now sees consentRequired = true
        mockMvc.perform(get("/api/privacy/me")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.consentRequired").value(true))
                .andExpect(jsonPath("$.currentPrivacyPolicyVersion").value("2.0.0"));

        // User accepts v2.0.0
        mockMvc.perform(post("/api/privacy/consent/accept")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "consentAccepted", true,
                                "privacyPolicyVersion", "2.0.0",
                                "termsVersion", "1.0.0"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.consentRequired").value(false))
                .andExpect(jsonPath("$.user.acceptedPrivacyPolicyVersion").value("2.0.0"));

        // Historical v1.0.0 record is preserved alongside v2.0.0
        List<UserConsent> history = userConsentRepository.findByUserIdOrderByConsentTimestampDesc(userId);
        assertEquals(2, history.size());
        assertEquals("2.0.0", history.get(0).getPrivacyPolicyVersion());
        assertEquals("1.0.0", history.get(1).getPrivacyPolicyVersion());

        // 10. Data export & privacy request & account closure
        mockMvc.perform(get("/api/privacy/export")
                        .header("Authorization", "Bearer " + userToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.export.account.email").value(email));

        mockMvc.perform(post("/api/privacy/requests")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "requestType", "DATA_ACCESS",
                                "details", "Requesting copy of my account activity."))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.request.status").value("PENDING"));

        mockMvc.perform(post("/api/privacy/account/close")
                        .header("Authorization", "Bearer " + userToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("reason", "Testing closure"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Closed account cannot sign in
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "StrongPass123!"))))
                .andExpect(status().isForbidden());
    }
}
