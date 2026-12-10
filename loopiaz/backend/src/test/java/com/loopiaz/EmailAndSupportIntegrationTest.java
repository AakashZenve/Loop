package com.loopiaz;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.model.EmailLog;
import com.loopiaz.model.User;
import com.loopiaz.repository.EmailLogRepository;
import com.loopiaz.repository.SupportTicketRepository;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.EmailNotificationService;
import com.loopiaz.service.EmailTransportService;
import com.loopiaz.service.RateLimiterService;
import jakarta.mail.MessagingException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = {
        "spring.datasource.url=jdbc:h2:mem:loopiaz_email_support_test_db;DB_CLOSE_DELAY=-1",
        "loopiaz.upload.dir=target/test-uploads-email-support",
        "loopiaz.mail.mode=staging",
        "loopiaz.mail.max-retries=2",
        "loopiaz.mail.retry-delay-seconds=1",
        "loopiaz.support.rate-limit.max-requests=5",
        "loopiaz.support.rate-limit.window-seconds=600",
        "loopiaz.seed.admin-password=SeedAdminPass123!",
        "loopiaz.auth.admin-mfa-required=false"
})
@SuppressWarnings("null")
class EmailAndSupportIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private EmailLogRepository emailLogRepository;

    @Autowired
    private SupportTicketRepository supportTicketRepository;

    @Autowired
    private EmailTransportService emailTransportService;

    @Autowired
    private EmailNotificationService emailNotificationService;

    @Autowired
    private RateLimiterService rateLimiterService;

    @Autowired
    private AuthService authService;

    @BeforeEach
    void setUp() {
        rateLimiterService.reset();
        emailTransportService.setTestDispatcherOverride(null);
    }

    @AfterEach
    void tearDown() {
        emailTransportService.setTestDispatcherOverride(null);
        rateLimiterService.reset();
    }

    private void awaitCondition(BooleanSupplier condition) throws InterruptedException {
        long deadline = System.currentTimeMillis() + 4000L;
        while (System.currentTimeMillis() < deadline) {
            if (condition.getAsBoolean()) {
                return;
            }
            Thread.sleep(25L);
        }
        assertTrue(condition.getAsBoolean(), "Timed out waiting for async email processing condition");
    }

    private JsonNode registerUser(String name, String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "name", name,
                                "email", email,
                                "password", password,
                                "consentAccepted", true))))
                .andExpect(status().isCreated())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    private JsonNode loginUser(String email, String password) throws Exception {
        MvcResult res = mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "email", email,
                                "password", password))))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(res.getResponse().getContentAsString());
    }

    @Test
    void welcomeEmailTriggersOnceOnRegisterAndFirstLoginWithoutDuplicates() throws Exception {
        // 1. New user registration triggers one welcome email
        String email1 = "welcome.new+" + System.nanoTime() + "@example.com";
        JsonNode regJson = registerUser("Rohan Verma", email1, "pass1234");
        long newUserId = regJson.get("user").get("id").asLong();

        awaitCondition(() -> {
            User u = userRepository.findById(newUserId).orElseThrow();
            return u.isWelcomeEmailSent();
        });

        List<EmailLog> logsForUser1 = emailLogRepository.findByUserIdOrderByCreatedAtDesc(newUserId);
        assertEquals(1, logsForUser1.size());
        EmailLog welcomeLog = logsForUser1.get(0);
        assertEquals("WELCOME", welcomeLog.getEmailType());
        assertEquals("Welcome to Loopiaz – We're Happy to Have You!", welcomeLog.getSubject());
        assertTrue(welcomeLog.getHtmlBody().contains("@media only screen and (max-width: 600px)"));
        assertTrue(welcomeLog.getHtmlBody().contains("#0066f5"));
        assertTrue(welcomeLog.getHtmlBody().contains("supportloopiaz@zenvevet.com"));
        assertEquals(2, countOccurrences(welcomeLog.getHtmlBody(), "cid:loopiaz-logo"));
        assertTrue(welcomeLog.getTextBody().contains("Dear Rohan Verma,"));
        assertTrue(welcomeLog.getTextBody().contains("Account Status: Active"));

        // 4. Subsequent login for newly registered user does not trigger duplicate welcome email
        loginUser(email1, "pass1234");
        Thread.sleep(100L);
        assertEquals(1, emailLogRepository.findByUserIdOrderByCreatedAtDesc(newUserId).size());

        // 2. Existing user whose welcome_email_sent is false receives one on first login
        String email2 = "legacy.user+" + System.nanoTime() + "@example.com";
        User legacy = new User("Meera Nair", email2, authService.hashPassword("pass1234"), "Editor", "Editing", null);
        legacy.setWelcomeEmailSent(false);
        legacy = userRepository.save(legacy);
        long legacyId = legacy.getId();

        loginUser(email2, "pass1234");
        awaitCondition(() -> userRepository.findById(legacyId).orElseThrow().isWelcomeEmailSent());
        assertEquals(1, emailLogRepository.findByUserIdOrderByCreatedAtDesc(legacyId).size());

        // 3. Second login for that user does not send a second welcome email
        loginUser(email2, "pass1234");
        Thread.sleep(100L);
        assertEquals(1, emailLogRepository.findByUserIdOrderByCreatedAtDesc(legacyId).size());
    }

    @Test
    void failedEmailIsLoggedAndRetriedSafelyViaAdmin() throws Exception {
        AtomicInteger callCount = new AtomicInteger(0);
        emailTransportService.setTestDispatcherOverride(message -> {
            callCount.incrementAndGet();
            throw new MessagingException("Simulated SMTP timeout smtp.secret.internal password=supersecret");
        });

        String email = "retry.test+" + System.nanoTime() + "@example.com";
        JsonNode regJson = registerUser("Retry User", email, "pass1234");
        long userId = regJson.get("user").get("id").asLong();

        awaitCondition(() -> {
            List<EmailLog> logs = emailLogRepository.findByUserIdOrderByCreatedAtDesc(userId);
            return !logs.isEmpty() && "RETRY_SCHEDULED".equals(logs.get(0).getDeliveryStatus());
        });

        EmailLog failedAttempt = emailLogRepository.findByUserIdOrderByCreatedAtDesc(userId).get(0);
        assertEquals(1, failedAttempt.getRetryCount());
        assertFalse(userRepository.findById(userId).orElseThrow().isWelcomeEmailSent());

        // Second automatic failure exhausts maxRetries=2 -> transitions to FAILED
        failedAttempt.setNextRetryAt(java.time.Instant.now().minusSeconds(1));
        emailLogRepository.save(failedAttempt);
        emailNotificationService.processScheduledRetries();

        EmailLog exhausted = emailLogRepository.findById(failedAttempt.getEmailId()).orElseThrow();
        assertEquals("FAILED", exhausted.getDeliveryStatus());
        assertEquals(2, exhausted.getRetryCount());
        assertEquals(2, callCount.get());
        assertNotNull(exhausted.getErrorMessage());
        assertFalse(exhausted.getErrorMessage().contains("supersecret"));
        assertFalse(exhausted.getErrorMessage().contains("smtp.secret.internal"));

        // Now restore working delivery and retry via Admin endpoint
        AtomicInteger retrySuccessCount = new AtomicInteger(0);
        emailTransportService.setTestDispatcherOverride(msg -> retrySuccessCount.incrementAndGet());
        String adminToken = loginUser("admin@loopiaz.com", "SeedAdminPass123!").get("token").asText();

        mockMvc.perform(post("/api/admin/emails/" + exhausted.getEmailId() + "/retry")
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email.deliveryStatus").value("SENT"));

        assertTrue(userRepository.findById(userId).orElseThrow().isWelcomeEmailSent());
        assertEquals(1, retrySuccessCount.get());
    }

    @Test
    void supportSubmissionTemplatesAttachmentsAuthorizationAndAdminManagement() throws Exception {
        String userAToken = registerUser("User <script>Alert</script> A", "usera+" + System.nanoTime() + "@example.com", "pass1234")
                .get("token").asText();
        String userBToken = registerUser("User B", "userb+" + System.nanoTime() + "@example.com", "pass1234")
                .get("token").asText();
        String adminToken = loginUser("admin@loopiaz.com", "SeedAdminPass123!").get("token").asText();

        // Reject unsafe attachment extension (.exe)
        MockMultipartFile unsafeExe = new MockMultipartFile(
                "attachment", "malware.exe", "application/octet-stream", new byte[] { 0x4D, 0x5A, 0x00 });
        mockMvc.perform(multipart("/api/support/tickets")
                        .file(unsafeExe)
                        .param("subject", "Help")
                        .param("category", "Account Issues")
                        .param("description", "Cannot update profile")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isBadRequest());

        // Reject header injection attempt
        mockMvc.perform(post("/api/support/tickets")
                        .header("Authorization", "Bearer " + userAToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "subject", "Line1\r\nBcc: attacker@evil.com",
                                "category", "Account Issues",
                                "description", "Testing injection"))))
                .andExpect(status().isBadRequest());

        // Submit valid support ticket with PNG attachment
        MockMultipartFile validPng = new MockMultipartFile(
                "attachment", "screenshot.png", "image/png",
                new byte[] { (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01, 0x02 });
        MvcResult createRes = mockMvc.perform(multipart("/api/support/tickets")
                        .file(validPng)
                        .param("subject", "Payment receipt not showing")
                        .param("category", "Payment Issues")
                        .param("description", "Paid for Creator Pro & need <receipt> review.")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.ticket.status").value("Open"))
                .andExpect(jsonPath("$.ticket.hasAttachment").value(true))
                .andReturn();

        JsonNode createdJson = objectMapper.readTree(createRes.getResponse().getContentAsString());
        String ticketId = createdJson.get("ticket").get("ticketId").asText();
        assertTrue(ticketId.startsWith("LPZ-"));

        // Wait for both support emails (team notification + user confirmation)
        awaitCondition(() -> emailLogRepository.findByReferenceIdOrderByCreatedAtDesc(ticketId).size() == 2);
        List<EmailLog> ticketEmails = emailLogRepository.findByReferenceIdOrderByCreatedAtDesc(ticketId);

        EmailLog teamNotification = ticketEmails.stream()
                .filter(e -> "SUPPORT_NOTIFICATION".equals(e.getEmailType()))
                .findFirst().orElseThrow();
        EmailLog userConfirmation = ticketEmails.stream()
                .filter(e -> "SUPPORT_CONFIRMATION".equals(e.getEmailType()))
                .findFirst().orElseThrow();

        assertEquals("supportloopiaz@zenvevet.com", teamNotification.getRecipient());
        assertEquals("New Support Request – " + ticketId, teamNotification.getSubject());
        assertTrue(teamNotification.getHtmlBody().contains("screenshot.png"));
        assertEquals(2, countOccurrences(teamNotification.getHtmlBody(), "cid:loopiaz-logo"));
        // XSS escaped in HTML template
        assertFalse(teamNotification.getHtmlBody().contains("<script>Alert</script>"));
        assertTrue(teamNotification.getHtmlBody().contains("&lt;script&gt;Alert&lt;/script&gt;"));

        assertEquals("Support Request Received – " + ticketId, userConfirmation.getSubject());
        assertEquals(2, countOccurrences(userConfirmation.getHtmlBody(), "cid:loopiaz-logo"));
        assertTrue(userConfirmation.getTextBody().contains("Ticket ID: " + ticketId));
        assertTrue(userConfirmation.getTextBody().contains("Status: Open"));

        // Admin email preview resolves inline CID logo to embedded PNG data URI for browser iframe rendering
        mockMvc.perform(get("/api/admin/emails/" + userConfirmation.getEmailId())
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email.htmlBody").value(org.hamcrest.Matchers.containsString("data:image/png;base64,")));

        // Authorization checks: User B cannot view User A's ticket or attachment; unauthenticated rejected
        mockMvc.perform(get("/api/support/tickets"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/support/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/support/tickets/" + ticketId + "/attachment")
                        .header("Authorization", "Bearer " + userBToken))
                .andExpect(status().isForbidden());

        // Owner CAN view & download attachment cleanly
        mockMvc.perform(get("/api/support/tickets/" + ticketId + "/attachment")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));

        // Non-admin user receives 403 on /api/admin/**
        mockMvc.perform(get("/api/admin/tickets")
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isForbidden());

        // Admin searches by ticketId, updates status to Resolved, and adds internal notes
        mockMvc.perform(get("/api/admin/tickets?q=" + ticketId)
                        .header("Authorization", "Bearer " + adminToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tickets.length()").value(1));

        mockMvc.perform(patch("/api/admin/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + adminToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "status", "Resolved",
                                "internalNotes", "Verified gateway transaction and resolved."))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticket.status").value("Resolved"))
                .andExpect(jsonPath("$.ticket.resolvedAt").isNotEmpty())
                .andExpect(jsonPath("$.ticket.internalNotes").value("Verified gateway transaction and resolved."));

        // Regular user ticket response does NOT expose internalNotes
        mockMvc.perform(get("/api/support/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + userAToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticket.status").value("Resolved"))
                .andExpect(jsonPath("$.ticket.internalNotes").doesNotExist());

        // Rate limiting triggers 429 on 6th request from User B within window
        for (int i = 0; i < 5; i++) {
            mockMvc.perform(post("/api/support/tickets")
                            .header("Authorization", "Bearer " + userBToken)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(objectMapper.writeValueAsString(Map.of(
                                    "subject", "Burst test " + i,
                                    "category", "Technical Problems",
                                    "description", "Testing rate limit"))))
                    .andExpect(status().isCreated());
        }
        mockMvc.perform(post("/api/support/tickets")
                        .header("Authorization", "Bearer " + userBToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "subject", "Burst test 6",
                                "category", "Technical Problems",
                                "description", "Should be rate limited"))))
                .andExpect(status().isTooManyRequests());

        assertTrue(supportTicketRepository.findByTicketId(ticketId).isPresent());
        awaitCondition(() -> emailLogRepository.findAllByOrderByCreatedAtDesc().stream()
                .noneMatch(e -> "QUEUED".equals(e.getDeliveryStatus())));
    }

    private int countOccurrences(String text, String needle) {
        int count = 0;
        int idx = 0;
        while ((idx = text.indexOf(needle, idx)) >= 0) {
            count++;
            idx += needle.length();
        }
        return count;
    }
}
