package com.loopiaz;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.repository.CrewMemberRepository;
import com.loopiaz.repository.ProductionProjectRepository;
import com.loopiaz.repository.StudioProfileRepository;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.TwilioHttpTransport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:loopiaz_phone_auth_test;DB_CLOSE_DELAY=-1",
        "loopiaz.twilio.mode=sms",
        "loopiaz.twilio.account-sid=AC_TEST_INTEGRATION",
        "loopiaz.twilio.auth-token=test_auth_token",
        "loopiaz.twilio.from-number=+15550001111",
        "loopiaz.otp.hmac-secret=test_otp_hmac_secret_32bytes_min!",
        "loopiaz.twilio.otp-cooldown-seconds=30",
        "loopiaz.ratelimit.auth-rpm=1000"
})
@SuppressWarnings({"null", "unchecked"})
class PhoneAuthIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private StudioProfileRepository studioProfileRepository;

    @Autowired
    private CrewMemberRepository crewMemberRepository;

    @Autowired
    private ProductionProjectRepository productionProjectRepository;

    @MockBean
    private TwilioHttpTransport twilioHttpTransport;

    @BeforeEach
    void setUp() throws Exception {
        reset(twilioHttpTransport);
        when(twilioHttpTransport.postForm(anyString(), anyString(), anyString(), anyMap()))
                .thenReturn(new TwilioHttpTransport.TwilioApiResponse(201, "{\"sid\":\"SM_TEST\"}", null));
    }

    @Test
    void freshStartupContainsNoDemoCrewFilmiazOrCastingData() throws Exception {
        mockMvc.perform(get("/api/filmiaz"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mockMvc.perform(get("/api/casting"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void mobileOtpRegisterAndLoginLifecycleWorksWithoutLeakingOtpOrAccountEnumeration() throws Exception {
        mockMvc.perform(get("/api/auth/phone/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.twilioConfigured").value(true));

        // 1. Send registration OTP: response must NEVER include devOtp or enumeration fields
        mockMvc.perform(post("/api/auth/phone/send-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phone", "9876500111",
                                "countryCode", "+91",
                                "purpose", "register"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.devOtp").doesNotExist())
                .andExpect(jsonPath("$.accountExists").doesNotExist())
                .andExpect(jsonPath("$.needsRegistration").doesNotExist())
                .andExpect(jsonPath("$.alreadyExists").doesNotExist())
                .andExpect(jsonPath("$.normalizedPhone").doesNotExist());

        ArgumentCaptor<Map<String, String>> formCaptor = ArgumentCaptor.forClass(Map.class);
        verify(twilioHttpTransport).postForm(anyString(), eq("AC_TEST_INTEGRATION"), eq("test_auth_token"), formCaptor.capture());
        String regOtp = formCaptor.getValue().get("Body").replaceAll(".*verification code is ([0-9]{6}).*", "$1");
        assertTrue(regOtp.matches("^[0-9]{6}$"));

        // 2. Wrong OTP fails
        mockMvc.perform(post("/api/auth/phone/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phone", "9876500111",
                                "countryCode", "+91",
                                "otp", "000000",
                                "name", "Karthik Mobile",
                                "consentAccepted", true
                        ))))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false));

        // 3. Valid OTP creates user and issues session token + HttpOnly cookies
        MvcResult regRes = mockMvc.perform(post("/api/auth/phone/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phone", "9876500111",
                                "countryCode", "+91",
                                "otp", regOtp,
                                "name", "Karthik Mobile",
                                "department", "Cinematography",
                                "consentAccepted", true
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.user.name").value("Karthik Mobile"))
                .andExpect(jsonPath("$.user.phone").value("+919876500111"))
                .andReturn();

        JsonNode regJson = objectMapper.readTree(regRes.getResponse().getContentAsString());
        String regToken = regJson.get("token").asText();
        assertFalse(regToken.isBlank());
        assertTrue(userRepository.findFirstByPhone("+919876500111").isPresent());

        // 4. Verify session token works with /api/auth/me and /api/auth/session
        mockMvc.perform(get("/api/auth/session"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(false))
                .andExpect(jsonPath("$.canRefresh").value(false));

        mockMvc.perform(get("/api/auth/session")
                        .header("Authorization", "Bearer " + regToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.user.phone").value("+919876500111"));

        mockMvc.perform(get("/api/auth/me")
                        .header("Authorization", "Bearer " + regToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.phone").value("+919876500111"));
    }

    @Test
    void registeredEmailAccountWithPhoneCanSignInViaMobileOtp() throws Exception {
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Priya Director",
                                "email", "priya.phone@loopiaz.com",
                                "password", "StrongPass123",
                                "phone", "9876500222",
                                "consentAccepted", true
                        ))))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.user.phone").value("+919876500222"));

        mockMvc.perform(post("/api/auth/phone/send-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phone", "+91 98765 00222",
                                "purpose", "login"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.devOtp").doesNotExist());

        ArgumentCaptor<Map<String, String>> formCaptor = ArgumentCaptor.forClass(Map.class);
        verify(twilioHttpTransport).postForm(anyString(), anyString(), anyString(), formCaptor.capture());
        String loginOtp = formCaptor.getValue().get("Body").replaceAll(".*verification code is ([0-9]{6}).*", "$1");

        mockMvc.perform(post("/api/auth/phone/verify-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phone", "9876500222",
                                "countryCode", "+91",
                                "otp", loginOtp
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value("priya.phone@loopiaz.com"));

        // Replay of same OTP must fail
        mockMvc.perform(post("/api/auth/phone/verify-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "phone", "9876500222",
                                "countryCode", "+91",
                                "otp", loginOtp
                        ))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void forgotPasswordByRegisteredEmailSendsTwilioOtpAndResetsPassword() throws Exception {
        String email = "reset.email." + System.nanoTime() + "@loopiaz.com";
        mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Reset Creator",
                                "email", email,
                                "password", "OldPass123!",
                                "phone", "9876500333",
                                "consentAccepted", true
                        ))))
                .andExpect(status().isCreated());

        // Unregistered email must return uniform 200 anti-enumeration response without contacting Twilio
        mockMvc.perform(post("/api/auth/password-reset/send-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", "unknown." + System.nanoTime() + "@loopiaz.com"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.devOtp").doesNotExist())
                .andExpect(jsonPath("$.accountExists").doesNotExist());
        verifyNoInteractions(twilioHttpTransport);

        // Registered email triggers Twilio OTP dispatch
        mockMvc.perform(post("/api/auth/password-reset/send-otp")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.devOtp").doesNotExist())
                .andExpect(jsonPath("$.targetMasked").exists());

        ArgumentCaptor<Map<String, String>> formCaptor = ArgumentCaptor.forClass(Map.class);
        verify(twilioHttpTransport).postForm(anyString(), eq("AC_TEST_INTEGRATION"), eq("test_auth_token"), formCaptor.capture());
        String resetOtp = formCaptor.getValue().get("Body").replaceAll(".*code is ([0-9]{6}).*", "$1");
        assertTrue(resetOtp.matches("^[0-9]{6}$"));

        // Confirm password reset using registered email + OTP
        mockMvc.perform(post("/api/auth/password-reset/confirm")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "otp", resetOtp,
                                "newPassword", "NewSecurePass2026!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        // Old password rejected, new password succeeds
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "OldPass123!"
                        ))))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "NewSecurePass2026!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void permanentAccountDeletionRemovesUserProfileDataAndRevokesSessions() throws Exception {
        String email = "delete.me." + System.nanoTime() + "@loopiaz.com";
        MvcResult regRes = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", "Delete Me Creator",
                                "email", email,
                                "password", "DeletePass123!",
                                "consentAccepted", true
                        ))))
                .andExpect(status().isCreated())
                .andReturn();

        JsonNode regJson = objectMapper.readTree(regRes.getResponse().getContentAsString());
        String token = regJson.get("token").asText();
        long userId = regJson.get("user").get("id").asLong();

        // Create StudioProfile + published CrewMember + ProductionProject
        mockMvc.perform(put("/api/studio/profile")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "fullName", "Delete Me Creator",
                                "email", email,
                                "publishInDiscover", true
                        ))))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/projects")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("title", "Temp Project"))))
                .andExpect(status().isCreated());

        assertTrue(studioProfileRepository.findByUserId(userId).isPresent());
        assertTrue(crewMemberRepository.findByUserId(userId).isPresent());
        assertFalse(productionProjectRepository.findByUserIdOrderByCreatedAtDesc(userId).isEmpty());

        // Missing DELETE confirmation rejected
        mockMvc.perform(delete("/api/auth/account")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "confirmation", "cancel",
                                "currentPassword", "DeletePass123!"
                        ))))
                .andExpect(status().isBadRequest());

        // Wrong password rejected
        mockMvc.perform(delete("/api/auth/account")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "confirmation", "DELETE",
                                "currentPassword", "WrongPass999!"
                        ))))
                .andExpect(status().isUnauthorized());

        // Valid permanent deletion succeeds
        mockMvc.perform(delete("/api/auth/account")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "confirmation", "DELETE",
                                "currentPassword", "DeletePass123!"
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        assertTrue(userRepository.findById(userId).isEmpty());
        assertTrue(studioProfileRepository.findByUserId(userId).isEmpty());
        assertTrue(crewMemberRepository.findByUserId(userId).isEmpty());
        assertTrue(productionProjectRepository.findByUserIdOrderByCreatedAtDesc(userId).isEmpty());

        // Old token and login are both rejected
        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", "DeletePass123!"
                        ))))
                .andExpect(status().isUnauthorized());
    }
}
