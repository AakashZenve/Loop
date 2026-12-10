package com.loopiaz.service;

import jakarta.activation.DataHandler;
import jakarta.mail.*;
import jakarta.mail.internet.*;
import jakarta.mail.util.ByteArrayDataSource;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

@Service
public class EmailTransportService {

    private static final Logger log = LoggerFactory.getLogger(EmailTransportService.class);

    @FunctionalInterface
    public interface TransportDispatcher {
        void send(MimeMessage message) throws MessagingException;
    }

    private final String mode;
    private final String fromAddress;
    private final String replyToAddress;
    private final String projectName;
    private final String smtpHost;
    private final int smtpPort;
    private final String smtpUsername;
    private final String smtpPassword;
    private final boolean smtpAuth;
    private final boolean smtpSsl;
    private final boolean smtpStartTls;
    private final EmailTemplateService templateService;
    private final FileStorageService fileStorageService;

    private volatile TransportDispatcher testDispatcherOverride;

    public EmailTransportService(
            @Value("${loopiaz.mail.mode:auto}") String mode,
            @Value("${loopiaz.mail.from:loopiaz@zenvevet.com}") String fromAddress,
            @Value("${loopiaz.mail.reply-to:supportloopiaz@zenvevet.com}") String replyToAddress,
            @Value("${loopiaz.app.name:Loopiaz}") String projectName,
            @Value("${loopiaz.mail.smtp.host:mail.zenvevet.com}") String smtpHost,
            @Value("${loopiaz.mail.smtp.port:465}") int smtpPort,
            @Value("${loopiaz.mail.smtp.username:loopiaz@zenvevet.com}") String smtpUsername,
            @Value("${loopiaz.mail.smtp.password:}") String smtpPassword,
            @Value("${loopiaz.mail.smtp.auth:true}") boolean smtpAuth,
            @Value("${loopiaz.mail.smtp.ssl:true}") boolean smtpSsl,
            @Value("${loopiaz.mail.smtp.starttls:false}") boolean smtpStartTls,
            EmailTemplateService templateService,
            FileStorageService fileStorageService) {
        this.mode = mode != null ? mode.trim().toLowerCase() : "auto";
        this.fromAddress = templateService.sanitizeHeaderValue(fromAddress, "loopiaz@zenvevet.com");
        this.replyToAddress = templateService.sanitizeHeaderValue(replyToAddress, "");
        this.projectName = templateService.sanitizeHeaderValue(projectName, "Loopiaz");
        this.smtpHost = smtpHost != null ? smtpHost.trim() : "";
        this.smtpPort = smtpPort;
        this.smtpUsername = smtpUsername != null ? smtpUsername.trim() : "";
        this.smtpPassword = smtpPassword != null ? smtpPassword : "";
        this.smtpAuth = smtpAuth;
        this.smtpSsl = smtpSsl;
        this.smtpStartTls = smtpStartTls;
        this.templateService = templateService;
        this.fileStorageService = fileStorageService;

        if (isSmtpMode()) {
            log.info("Email transport initialized in SMTP mode (host={}, port={}, ssl={}, starttls={}, auth={})",
                    this.smtpHost, this.smtpPort, this.smtpSsl, this.smtpStartTls, this.smtpAuth);
        } else {
            log.warn("Email transport running in STAGING mode (mode={}); emails will be logged as SENT_STAGING and NOT sent via SMTP. " +
                    "Set LOOPIAZ_SMTP_PASSWORD in backend/.env to enable real SMTP delivery.", this.mode);
        }
    }

    public boolean isSmtpMode() {
        if ("staging".equals(mode)) {
            return false;
        }
        if ("smtp".equals(mode)) {
            return !smtpHost.isEmpty();
        }
        if ("auto".equals(mode)) {
            return !smtpHost.isEmpty() && (!smtpAuth || (!smtpUsername.isEmpty() && !smtpPassword.isEmpty()));
        }
        return false;
    }

    public String getFromAddress() {
        return fromAddress;
    }

    public String getReplyToAddress() {
        return replyToAddress;
    }

    public void setTestDispatcherOverride(TransportDispatcher dispatcherOverride) {
        this.testDispatcherOverride = dispatcherOverride;
    }

    public boolean deliver(
            String recipient,
            String subject,
            String htmlBody,
            String textBody,
            String attachmentRef,
            String attachmentOriginalName) throws MessagingException {

        if (templateService.containsHeaderInjection(recipient) || templateService.containsHeaderInjection(subject)) {
            throw new MessagingException("Rejected unsafe email headers.");
        }

        String safeRecipient = templateService.sanitizeHeaderValue(recipient, "");
        String safeSubject = templateService.sanitizeHeaderValue(subject, "Notification");
        InternetAddress[] toAddresses = InternetAddress.parse(safeRecipient, true);
        if (toAddresses.length != 1) {
            throw new MessagingException("Invalid recipient email address.");
        }

        Session session = buildSession();
        MimeMessage message = new MimeMessage(session);
        try {
            message.setFrom(new InternetAddress(fromAddress, projectName, StandardCharsets.UTF_8.name()));
        } catch (Exception ex) {
            message.setFrom(new InternetAddress(fromAddress));
        }
        if (!replyToAddress.isEmpty() && !templateService.containsHeaderInjection(replyToAddress)) {
            InternetAddress[] replyToAddresses = InternetAddress.parse(replyToAddress, true);
            if (replyToAddresses.length > 0) {
                message.setReplyTo(replyToAddresses);
            }
        }
        message.setRecipients(Message.RecipientType.TO, toAddresses);
        message.setSubject(safeSubject, StandardCharsets.UTF_8.name());

        MimeBodyPart textPart = new MimeBodyPart();
        textPart.setText(textBody != null ? textBody : "", StandardCharsets.UTF_8.name());

        MimeBodyPart htmlPart = new MimeBodyPart();
        htmlPart.setContent(htmlBody != null ? htmlBody : "", "text/html; charset=UTF-8");

        MimeMultipart alternative = new MimeMultipart("alternative");
        alternative.addBodyPart(textPart);
        alternative.addBodyPart(htmlPart);

        Multipart rootContent = alternative;
        byte[] logoBytes = templateService.getLoopiazLogoPngBytes();
        boolean attachLogo = logoBytes != null
                && logoBytes.length > 0
                && htmlBody != null
                && htmlBody.contains("cid:" + EmailTemplateService.LOGO_CONTENT_ID);

        if (attachLogo) {
            MimeBodyPart altWrapper = new MimeBodyPart();
            altWrapper.setContent(alternative);

            MimeBodyPart logoPart = new MimeBodyPart();
            logoPart.setDataHandler(new DataHandler(new ByteArrayDataSource(logoBytes, "image/png")));
            logoPart.setContentID("<" + EmailTemplateService.LOGO_CONTENT_ID + ">");
            logoPart.setDisposition(Part.INLINE);
            logoPart.setFileName(EmailTemplateService.LOGO_FILE_NAME);
            logoPart.setHeader("Content-Type", "image/png; name=\"" + EmailTemplateService.LOGO_FILE_NAME + "\"");

            MimeMultipart related = new MimeMultipart("related");
            related.addBodyPart(altWrapper);
            related.addBodyPart(logoPart);
            rootContent = related;
        }

        Path attachmentPath = attachmentRef != null ? fileStorageService.resolveSupportAttachmentPath(attachmentRef) : null;
        if (attachmentPath != null && Files.exists(attachmentPath)) {
            MimeBodyPart contentWrapper = new MimeBodyPart();
            contentWrapper.setContent(rootContent);

            MimeBodyPart filePart = new MimeBodyPart();
            try {
                filePart.attachFile(attachmentPath.toFile());
                if (attachmentOriginalName != null && !attachmentOriginalName.isBlank()) {
                    filePart.setFileName(templateService.sanitizeHeaderValue(attachmentOriginalName, "attachment"));
                }
            } catch (Exception e) {
                throw new MessagingException("Unable to attach support file cleanly.");
            }

            MimeMultipart mixed = new MimeMultipart("mixed");
            mixed.addBodyPart(contentWrapper);
            mixed.addBodyPart(filePart);
            rootContent = mixed;
        }

        message.setContent(rootContent);

        message.saveChanges();

        if (testDispatcherOverride != null) {
            testDispatcherOverride.send(message);
            return true;
        }

        if (isSmtpMode()) {
            Transport.send(message);
            return true;
        }

        // Staging mode: MimeMessage built & validated without opening external SMTP sockets.
        return false;
    }

    Properties buildSessionProperties() {
        Properties props = new Properties();
        props.put("mail.transport.protocol", "smtp");
        props.put("mail.smtp.connectiontimeout", "5000");
        props.put("mail.smtp.timeout", "8000");
        props.put("mail.smtp.writetimeout", "8000");

        if (!smtpHost.isEmpty()) {
            props.put("mail.smtp.host", smtpHost);
            props.put("mail.smtp.port", String.valueOf(smtpPort));
            props.put("mail.smtp.auth", String.valueOf(smtpAuth));
            if (smtpSsl) {
                props.put("mail.smtp.ssl.enable", "true");
                props.put("mail.smtp.ssl.checkserveridentity", "true");
                props.put("mail.smtp.starttls.enable", "false");
            } else {
                props.put("mail.smtp.ssl.enable", "false");
                props.put("mail.smtp.starttls.enable", String.valueOf(smtpStartTls));
            }
        }
        return props;
    }

    private Session buildSession() {
        Properties props = buildSessionProperties();

        if (smtpAuth && !smtpUsername.isEmpty()) {
            return Session.getInstance(props, new Authenticator() {
                @Override
                protected PasswordAuthentication getPasswordAuthentication() {
                    return new PasswordAuthentication(smtpUsername, smtpPassword);
                }
            });
        }
        return Session.getInstance(props);
    }
}
