package com.loopiaz.service;

import com.loopiaz.model.SupportTicket;
import com.loopiaz.model.User;
import jakarta.mail.BodyPart;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;

class EmailTransportServiceTest {

    private EmailTemplateService createTemplateService() {
        return new EmailTemplateService(
                "Loopiaz",
                "https://loopiaz.zenvevet.com",
                "supportloopiaz@zenvevet.com");
    }

    private EmailTransportService createService(String mode, String password, int port, boolean ssl, boolean startTls)
            throws Exception {
        EmailTemplateService templateService = createTemplateService();
        FileStorageService fileStorageService = new FileStorageService("target/test-uploads-transport");
        return new EmailTransportService(
                mode,
                "loopiaz@zenvevet.com",
                "supportloopiaz@zenvevet.com",
                "Loopiaz",
                "mail.zenvevet.com",
                port,
                "loopiaz@zenvevet.com",
                password,
                true,
                ssl,
                startTls,
                templateService,
                fileStorageService);
    }

    @Test
    void autoModeOnlyEnablesSmtpWhenPasswordEnvVarIsPresent() throws Exception {
        EmailTransportService withoutPassword = createService("auto", "", 465, true, false);
        assertFalse(withoutPassword.isSmtpMode());

        EmailTransportService withPassword = createService("auto", "secret-pass", 465, true, false);
        assertTrue(withPassword.isSmtpMode());

        EmailTransportService forcedStaging = createService("staging", "secret-pass", 465, true, false);
        assertFalse(forcedStaging.isSmtpMode());
    }

    @Test
    void cpanelSslPort465ConfiguresImplicitSslAndDisablesStartTls() throws Exception {
        EmailTransportService service = createService("auto", "secret-pass", 465, true, true);
        Properties props = service.buildSessionProperties();

        assertEquals("mail.zenvevet.com", props.getProperty("mail.smtp.host"));
        assertEquals("465", props.getProperty("mail.smtp.port"));
        assertEquals("true", props.getProperty("mail.smtp.auth"));
        assertEquals("true", props.getProperty("mail.smtp.ssl.enable"));
        assertEquals("true", props.getProperty("mail.smtp.ssl.checkserveridentity"));
        assertEquals("false", props.getProperty("mail.smtp.starttls.enable"));
    }

    @Test
    void deliverSetsSingleCpanelFromAndSupportReplyToHeaders() throws Exception {
        EmailTransportService service = createService("staging", "", 465, true, false);
        AtomicReference<MimeMessage> captured = new AtomicReference<>();
        service.setTestDispatcherOverride(captured::set);

        service.deliver(
                "creator@example.com",
                "Welcome to Loopiaz",
                "<p>Hello</p>",
                "Hello",
                null,
                null);

        MimeMessage msg = captured.get();
        assertNotNull(msg);
        assertEquals("loopiaz@zenvevet.com", ((InternetAddress) msg.getFrom()[0]).getAddress());
        assertEquals("supportloopiaz@zenvevet.com", ((InternetAddress) msg.getReplyTo()[0]).getAddress());
    }

    @Test
    void deliverAttachesInlineLoopiazLogoForTopAndBottomTemplateRenderingAndSupportsFileAttachments() throws Exception {
        EmailTemplateService templateService = createTemplateService();
        FileStorageService fileStorageService = new FileStorageService("target/test-uploads-transport-logo");
        EmailTransportService service = new EmailTransportService(
                "staging",
                "loopiaz@zenvevet.com",
                "supportloopiaz@zenvevet.com",
                "Loopiaz",
                "mail.zenvevet.com",
                465,
                "loopiaz@zenvevet.com",
                "",
                true,
                true,
                false,
                templateService,
                fileStorageService);

        User user = new User("Asha", "asha@example.com", "pass1234", "Director", "Direction", null);
        EmailTemplateService.RenderedEmail welcome = templateService.renderWelcomeEmail(user);
        assertEquals(2, countOccurrences(welcome.htmlBody(), "cid:loopiaz-logo"));

        AtomicReference<MimeMessage> welcomeCaptured = new AtomicReference<>();
        service.setTestDispatcherOverride(welcomeCaptured::set);
        service.deliver(user.getEmail(), welcome.subject(), welcome.htmlBody(), welcome.textBody(), null, null);

        List<BodyPart> welcomeParts = collectLeafParts(welcomeCaptured.get().getContent());
        assertTrue(welcomeParts.stream().anyMatch(part -> isInlineLogoPart(part)));

        SupportTicket ticket = new SupportTicket();
        ticket.setTicketId("LPZ-TEST-01");
        ticket.setRequesterName("Asha");
        ticket.setRequesterEmail("asha@example.com");
        ticket.setSubject("Need help");
        ticket.setCategory("Technical Problems");
        ticket.setDescription("Cannot upload reel.");

        MockMultipartFile png = new MockMultipartFile(
                "attachment", "issue.png", "image/png",
                new byte[] { (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x01, 0x02 });
        FileStorageService.StoredSupportAttachment stored = fileStorageService.storeSupportAttachment(png,
                ticket.getTicketId());
        ticket.setAttachmentReference(stored.storageReference());
        ticket.setAttachmentOriginalName(stored.originalFilename());

        EmailTemplateService.RenderedEmail supportNotification = templateService.renderSupportNotificationEmail(ticket);
        EmailTemplateService.RenderedEmail supportConfirmation = templateService.renderSupportConfirmationEmail(ticket);
        assertEquals(2, countOccurrences(supportNotification.htmlBody(), "cid:loopiaz-logo"));
        assertEquals(2, countOccurrences(supportConfirmation.htmlBody(), "cid:loopiaz-logo"));

        AtomicReference<MimeMessage> supportCaptured = new AtomicReference<>();
        service.setTestDispatcherOverride(supportCaptured::set);
        service.deliver(
                "supportloopiaz@zenvevet.com",
                supportNotification.subject(),
                supportNotification.htmlBody(),
                supportNotification.textBody(),
                ticket.getAttachmentReference(),
                ticket.getAttachmentOriginalName());

        List<BodyPart> supportParts = collectLeafParts(supportCaptured.get().getContent());
        assertTrue(supportParts.stream().anyMatch(part -> isInlineLogoPart(part)));
        assertTrue(supportParts.stream().anyMatch(part -> isAttachmentNamed(part, "issue.png")));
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

    private List<BodyPart> collectLeafParts(Object content) throws Exception {
        List<BodyPart> leaves = new ArrayList<>();
        if (content instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                BodyPart part = multipart.getBodyPart(i);
                Object nested = part.getContent();
                if (nested instanceof Multipart) {
                    leaves.addAll(collectLeafParts(nested));
                } else {
                    leaves.add(part);
                }
            }
        }
        return leaves;
    }

    private boolean isInlineLogoPart(BodyPart part) {
        try {
            String[] contentIds = part.getHeader("Content-ID");
            return Part.INLINE.equalsIgnoreCase(part.getDisposition())
                    && contentIds != null
                    && contentIds.length > 0
                    && contentIds[0].contains("<loopiaz-logo>")
                    && "loopiaz-logo.png".equals(part.getFileName());
        } catch (Exception ex) {
            return false;
        }
    }

    private boolean isAttachmentNamed(BodyPart part, String filename) {
        try {
            return filename.equals(part.getFileName());
        } catch (Exception ex) {
            return false;
        }
    }
}
