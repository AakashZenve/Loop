package com.loopiaz.service;

import com.loopiaz.model.EmailLog;
import com.loopiaz.model.SupportTicket;
import com.loopiaz.model.User;
import com.loopiaz.repository.EmailLogRepository;
import com.loopiaz.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.task.TaskExecutor;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Service
@SuppressWarnings("null")
public class EmailNotificationService {

    private static final Logger log = LoggerFactory.getLogger(EmailNotificationService.class);

    public static final String TYPE_WELCOME = "WELCOME";
    public static final String TYPE_SUPPORT_NOTIFICATION = "SUPPORT_NOTIFICATION";
    public static final String TYPE_SUPPORT_CONFIRMATION = "SUPPORT_CONFIRMATION";
    public static final String TYPE_SUBSCRIPTION_EXPIRY = "SUBSCRIPTION_EXPIRY";

    public static final String STATUS_QUEUED = "QUEUED";
    public static final String STATUS_RETRY_SCHEDULED = "RETRY_SCHEDULED";
    public static final String STATUS_SENT = "SENT";
    public static final String STATUS_SENT_STAGING = "SENT_STAGING";
    public static final String STATUS_FAILED = "FAILED";

    private static final List<String> ACTIVE_OR_SENT_WELCOME_STATUSES = List.of(
            STATUS_QUEUED, STATUS_RETRY_SCHEDULED, STATUS_SENT, STATUS_SENT_STAGING
    );

    private final EmailLogRepository emailLogRepository;
    private final UserRepository userRepository;
    private final EmailTemplateService emailTemplateService;
    private final EmailTransportService emailTransportService;
    private final TaskExecutor emailTaskExecutor;
    private final int maxRetries;
    private final long retryDelaySeconds;
    private final StringRedisTemplate redisTemplate;
    private final Object[] userWelcomeLocks = createStripedLocks();

    private static Object[] createStripedLocks() {
        Object[] locks = new Object[256];
        for (int i = 0; i < locks.length; i++) {
            locks[i] = new Object();
        }
        return locks;
    }

    public EmailNotificationService(
            EmailLogRepository emailLogRepository,
            UserRepository userRepository,
            EmailTemplateService emailTemplateService,
            EmailTransportService emailTransportService,
            @Qualifier("emailTaskExecutor") TaskExecutor emailTaskExecutor,
            @Value("${loopiaz.mail.max-retries:3}") int maxRetries,
            @Value("${loopiaz.mail.retry-delay-seconds:30}") long retryDelaySeconds,
            @Autowired(required = false) StringRedisTemplate redisTemplate) {
        this.emailLogRepository = emailLogRepository;
        this.userRepository = userRepository;
        this.emailTemplateService = emailTemplateService;
        this.emailTransportService = emailTransportService;
        this.emailTaskExecutor = emailTaskExecutor;
        this.maxRetries = Math.max(1, maxRetries);
        this.retryDelaySeconds = Math.max(1, retryDelaySeconds);
        this.redisTemplate = redisTemplate;
    }

    /**
     * Enqueues at most one welcome email per user with idempotency protection.
     */
    public Optional<EmailLog> enqueueWelcomeEmailIfNeeded(User user) {
        if (user == null || user.getId() == null) {
            return Optional.empty();
        }
        Object lock = userWelcomeLocks[Math.floorMod(user.getId().hashCode(), userWelcomeLocks.length)];
        synchronized (lock) {
            Optional<User> freshUserOpt = userRepository.findById(user.getId());
            if (freshUserOpt.isEmpty()) {
                return Optional.empty();
            }
            User freshUser = freshUserOpt.get();
            if (freshUser.isWelcomeEmailSent()) {
                return Optional.empty();
            }
            boolean alreadyQueuedOrSent = emailLogRepository.existsByUserIdAndEmailTypeAndDeliveryStatusIn(
                    freshUser.getId(), TYPE_WELCOME, ACTIVE_OR_SENT_WELCOME_STATUSES);
            if (alreadyQueuedOrSent) {
                return Optional.empty();
            }

            EmailTemplateService.RenderedEmail rendered = emailTemplateService.renderWelcomeEmail(freshUser);
            EmailLog entry = new EmailLog();
            entry.setUserId(freshUser.getId());
            entry.setEmailType(TYPE_WELCOME);
            entry.setRecipient(emailTemplateService.sanitizeHeaderValue(freshUser.getEmail(), ""));
            entry.setSubject(rendered.subject());
            entry.setHtmlBody(rendered.htmlBody());
            entry.setTextBody(rendered.textBody());
            entry.setDeliveryStatus(STATUS_QUEUED);
            entry.setRetryCount(0);
            entry.setMaxRetries(maxRetries);

            EmailLog saved = emailLogRepository.save(entry);
            scheduleAsyncDispatch(saved.getEmailId());
            return Optional.of(saved);
        }
    }

    /**
     * Enqueues support notification to official support team and confirmation email to requester.
     */
    public void enqueueSupportEmails(SupportTicket ticket) {
        if (ticket == null) return;

        // 1. Official support team notification
        EmailTemplateService.RenderedEmail adminMail = emailTemplateService.renderSupportNotificationEmail(ticket);
        EmailLog adminLog = new EmailLog();
        adminLog.setUserId(ticket.getUserId());
        adminLog.setEmailType(TYPE_SUPPORT_NOTIFICATION);
        adminLog.setRecipient(emailTemplateService.getSupportEmail());
        adminLog.setSubject(adminMail.subject());
        adminLog.setHtmlBody(adminMail.htmlBody());
        adminLog.setTextBody(adminMail.textBody());
        adminLog.setReferenceId(ticket.getTicketId());
        adminLog.setAttachmentPath(ticket.getAttachmentReference());
        adminLog.setAttachmentName(ticket.getAttachmentOriginalName());
        adminLog.setDeliveryStatus(STATUS_QUEUED);
        adminLog.setRetryCount(0);
        adminLog.setMaxRetries(maxRetries);
        EmailLog savedAdminLog = emailLogRepository.save(adminLog);
        scheduleAsyncDispatch(savedAdminLog.getEmailId());

        // 2. Requester confirmation email
        EmailTemplateService.RenderedEmail userMail = emailTemplateService.renderSupportConfirmationEmail(ticket);
        EmailLog userLog = new EmailLog();
        userLog.setUserId(ticket.getUserId());
        userLog.setEmailType(TYPE_SUPPORT_CONFIRMATION);
        userLog.setRecipient(emailTemplateService.sanitizeHeaderValue(ticket.getRequesterEmail(), ""));
        userLog.setSubject(userMail.subject());
        userLog.setHtmlBody(userMail.htmlBody());
        userLog.setTextBody(userMail.textBody());
        userLog.setReferenceId(ticket.getTicketId());
        userLog.setDeliveryStatus(STATUS_QUEUED);
        userLog.setRetryCount(0);
        userLog.setMaxRetries(maxRetries);
        EmailLog savedUserLog = emailLogRepository.save(userLog);
        scheduleAsyncDispatch(savedUserLog.getEmailId());
    }

    public Optional<EmailLog> enqueueSubscriptionExpiryReminder(User user, com.loopiaz.model.PlanRequest plan) {
        if (user == null || user.getEmail() == null || user.getEmail().isBlank() || plan == null) {
            return Optional.empty();
        }
        String safeName = emailTemplateService.sanitizeHeaderValue(user.getName(), "Creator");
        String safePlan = emailTemplateService.sanitizeHeaderValue(plan.getPlanName(), "Loopiaz Plan");
        String expiryText = plan.getExpiresAt() != null ? plan.getExpiresAt().toString() : "soon";

        EmailLog entry = new EmailLog();
        entry.setUserId(user.getId());
        entry.setEmailType(TYPE_SUBSCRIPTION_EXPIRY);
        entry.setRecipient(emailTemplateService.sanitizeHeaderValue(user.getEmail(), ""));
        entry.setSubject("Your Loopiaz " + safePlan + " subscription is expiring soon");
        entry.setTextBody("Hi " + safeName + ",\n\nYour " + safePlan + " subscription (" + plan.getPrice() + ") will expire on "
                + expiryText + ". Renew in your My Subscription dashboard to keep your premium features active without interruption.\n\n— Loopiaz");
        entry.setHtmlBody("<p>Hi " + org.springframework.web.util.HtmlUtils.htmlEscape(safeName) + ",</p>"
                + "<p>Your <strong>" + org.springframework.web.util.HtmlUtils.htmlEscape(safePlan) + "</strong> subscription ("
                + org.springframework.web.util.HtmlUtils.htmlEscape(plan.getPrice() != null ? plan.getPrice() : "")
                + ") will expire on <strong>" + org.springframework.web.util.HtmlUtils.htmlEscape(expiryText) + "</strong>.</p>"
                + "<p>Renew in your <strong>My Subscription</strong> dashboard to keep your premium features active without interruption.</p>");
        entry.setReferenceId("plan-" + plan.getId());
        entry.setDeliveryStatus(STATUS_QUEUED);
        entry.setRetryCount(0);
        entry.setMaxRetries(maxRetries);
        EmailLog saved = emailLogRepository.save(entry);
        scheduleAsyncDispatch(saved.getEmailId());
        return Optional.of(saved);
    }

    private void scheduleAsyncDispatch(Long emailId) {
        if (emailId == null) return;
        emailTaskExecutor.execute(() -> dispatchEmailLog(emailId));
    }

    public EmailLog dispatchEmailLog(Long emailId) {
        Optional<EmailLog> opt = emailLogRepository.findById(emailId);
        if (opt.isEmpty()) {
            return null;
        }
        EmailLog entry = opt.get();
        if (STATUS_SENT.equals(entry.getDeliveryStatus()) || STATUS_SENT_STAGING.equals(entry.getDeliveryStatus())) {
            return entry;
        }

        try {
            boolean sentViaSmtp = emailTransportService.deliver(
                    entry.getRecipient(),
                    entry.getSubject(),
                    entry.getHtmlBody(),
                    entry.getTextBody(),
                    entry.getAttachmentPath(),
                    entry.getAttachmentName()
            );

            Instant now = Instant.now();
            entry.setDeliveryStatus(sentViaSmtp ? STATUS_SENT : STATUS_SENT_STAGING);
            entry.setSentAt(now);
            entry.setNextRetryAt(null);
            entry.setErrorMessage(null);
            EmailLog saved = emailLogRepository.save(entry);

            if (TYPE_WELCOME.equals(entry.getEmailType()) && entry.getUserId() != null) {
                userRepository.findById(entry.getUserId()).ifPresent(u -> {
                    if (!u.isWelcomeEmailSent()) {
                        u.setWelcomeEmailSent(true);
                        u.setWelcomeEmailSentAt(now);
                        userRepository.save(u);
                    }
                });
            }
            return saved;
        } catch (Exception ex) {
            int nextRetryCount = entry.getRetryCount() + 1;
            entry.setRetryCount(nextRetryCount);
            entry.setErrorMessage(sanitizeErrorSummary(ex));
            if (nextRetryCount < entry.getMaxRetries()) {
                long delay = retryDelaySeconds * (1L << Math.min(nextRetryCount - 1, 4));
                entry.setDeliveryStatus(STATUS_RETRY_SCHEDULED);
                entry.setNextRetryAt(Instant.now().plusSeconds(delay));
            } else {
                entry.setDeliveryStatus(STATUS_FAILED);
                entry.setNextRetryAt(null);
            }
            log.warn("Email delivery attempt {} failed for emailId={} type={}: {}",
                    nextRetryCount, emailId, entry.getEmailType(), ex.getMessage(), ex);
            return emailLogRepository.save(entry);
        }
    }

    @Scheduled(fixedDelayString = "${loopiaz.mail.retry-poll-ms:30000}", initialDelay = 30000)
    public void processScheduledRetries() {
        List<EmailLog> due = emailLogRepository.findByDeliveryStatusAndNextRetryAtBefore(
                STATUS_RETRY_SCHEDULED, Instant.now());
        for (EmailLog item : due) {
            if (tryAcquireRetryLock(item.getEmailId())) {
                dispatchEmailLog(item.getEmailId());
            }
        }
    }

    private boolean tryAcquireRetryLock(Long emailId) {
        if (redisTemplate == null || emailId == null) {
            return true;
        }
        try {
            Boolean acquired = redisTemplate.opsForValue().setIfAbsent(
                    "loopiaz:mail:retry:lock:" + emailId,
                    "1",
                    Duration.ofSeconds(25));
            return Boolean.TRUE.equals(acquired);
        } catch (Exception ex) {
            return true;
        }
    }

    public EmailLog retryEmailNow(Long emailId) {
        Optional<EmailLog> opt = emailLogRepository.findById(emailId);
        if (opt.isEmpty()) {
            return null;
        }
        EmailLog entry = opt.get();
        if (STATUS_SENT.equals(entry.getDeliveryStatus()) || STATUS_SENT_STAGING.equals(entry.getDeliveryStatus())) {
            return entry;
        }
        if (entry.getRetryCount() >= entry.getMaxRetries()) {
            entry.setMaxRetries(entry.getRetryCount() + 1);
        }
        entry.setDeliveryStatus(STATUS_QUEUED);
        entry.setNextRetryAt(null);
        emailLogRepository.save(entry);
        return dispatchEmailLog(emailId);
    }

    private String sanitizeErrorSummary(Exception ex) {
        if (ex instanceof jakarta.mail.AuthenticationFailedException) {
            return "Mail server authentication failed. Verify server SMTP credentials.";
        }
        if (ex instanceof jakarta.mail.SendFailedException) {
            return "Recipient address rejected during delivery attempt.";
        }
        return "Temporary email delivery failure. Scheduled for retry.";
    }
}
