package com.loopiaz.controller;

import com.loopiaz.model.EmailLog;
import com.loopiaz.model.SupportTicket;
import com.loopiaz.model.User;
import com.loopiaz.repository.EmailLogRepository;
import com.loopiaz.repository.SupportTicketRepository;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.EmailNotificationService;
import com.loopiaz.service.EmailTemplateService;
import com.loopiaz.service.SecurityMonitorService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/admin")
@SuppressWarnings("null")
public class AdminEmailController {

    public static final List<String> ALLOWED_TICKET_STATUSES = List.of(
            "Open",
            "In Progress",
            "Waiting for User",
            "Resolved",
            "Closed"
    );

    private final AuthService authService;
    private final UserRepository userRepository;
    private final EmailLogRepository emailLogRepository;
    private final SupportTicketRepository supportTicketRepository;
    private final EmailNotificationService emailNotificationService;
    private final EmailTemplateService emailTemplateService;
    private final SecurityMonitorService securityMonitorService;

    public AdminEmailController(
            AuthService authService,
            UserRepository userRepository,
            EmailLogRepository emailLogRepository,
            SupportTicketRepository supportTicketRepository,
            EmailNotificationService emailNotificationService,
            EmailTemplateService emailTemplateService,
            SecurityMonitorService securityMonitorService) {
        this.authService = authService;
        this.userRepository = userRepository;
        this.emailLogRepository = emailLogRepository;
        this.supportTicketRepository = supportTicketRepository;
        this.emailNotificationService = emailNotificationService;
        this.emailTemplateService = emailTemplateService;
        this.securityMonitorService = securityMonitorService;
    }

    private ResponseEntity<Map<String, Object>> authorizeAdmin(String authHeader, HttpServletRequest request) {
        return authService.authorizeAdminPrincipal(authHeader, request);
    }

    private Map<String, Object> toAdminTicketDto(SupportTicket t) {
        Map<String, Object> dto = new LinkedHashMap<>(SupportController.toUserTicketDto(t));
        dto.put("internalNotes", t.getInternalNotes() != null ? t.getInternalNotes() : "");
        return dto;
    }

    private Map<String, Object> toEmailLogDto(EmailLog log, boolean includeBodies) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("emailId", log.getEmailId());
        dto.put("userId", log.getUserId());
        dto.put("emailType", log.getEmailType());
        dto.put("recipient", log.getRecipient());
        dto.put("subject", log.getSubject());
        dto.put("deliveryStatus", log.getDeliveryStatus());
        dto.put("sentAt", log.getSentAt() != null ? log.getSentAt().toString() : null);
        dto.put("retryCount", log.getRetryCount());
        dto.put("maxRetries", log.getMaxRetries());
        dto.put("nextRetryAt", log.getNextRetryAt() != null ? log.getNextRetryAt().toString() : null);
        dto.put("errorMessage", log.getErrorMessage());
        dto.put("referenceId", log.getReferenceId());
        dto.put("attachmentName", log.getAttachmentName());
        dto.put("createdAt", log.getCreatedAt() != null ? log.getCreatedAt().toString() : null);
        dto.put("updatedAt", log.getUpdatedAt() != null ? log.getUpdatedAt().toString() : null);
        if (includeBodies) {
            dto.put("htmlBody", emailTemplateService.renderForBrowserPreview(log.getHtmlBody()));
            dto.put("textBody", log.getTextBody() != null ? log.getTextBody() : "");
        }
        return dto;
    }

    @GetMapping("/overview")
    public ResponseEntity<?> getOverview(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authorizeAdmin(authHeader, request);
        if (authError != null) return authError;

        long totalUsers = userRepository.count();
        long welcomeSent = userRepository.countByWelcomeEmailSentTrue();
        long totalEmails = emailLogRepository.count();
        long sentCount = emailLogRepository.countByDeliveryStatusIn(List.of(
                EmailNotificationService.STATUS_SENT, EmailNotificationService.STATUS_SENT_STAGING));
        long failedCount = emailLogRepository.countByDeliveryStatusIn(List.of(
                EmailNotificationService.STATUS_FAILED, EmailNotificationService.STATUS_RETRY_SCHEDULED));
        long totalTickets = supportTicketRepository.count();
        long openTickets = supportTicketRepository.countByStatusInIgnoreCase(List.of(
                "Open", "In Progress", "Waiting for User"));

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalUsers", totalUsers);
        stats.put("welcomeEmailsSent", welcomeSent);
        stats.put("welcomeEmailsPending", Math.max(0L, totalUsers - welcomeSent));
        stats.put("totalEmails", totalEmails);
        stats.put("deliveredEmails", sentCount);
        stats.put("failedOrRetryingEmails", failedCount);
        stats.put("totalTickets", totalTickets);
        stats.put("activeTickets", openTickets);
        stats.put("resolvedTickets", Math.max(0L, totalTickets - openTickets));
        stats.put("supportEmail", emailTemplateService.getSupportEmail());

        return ResponseEntity.ok(Map.of("success", true, "overview", stats));
    }

    @GetMapping("/welcome-status")
    public ResponseEntity<?> getWelcomeStatus(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(value = "q", required = false) String q,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "200") int size,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authorizeAdmin(authHeader, request);
        if (authError != null) return authError;

        String filter = q != null ? q.trim() : "";
        int safePage = Math.max(0, page);
        int safeSize = Math.min(200, Math.max(1, size));
        Page<User> usersPage = userRepository.searchUsersPaged(
                filter.isEmpty() ? null : filter,
                PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "id")));
        List<User> pagedUsers = usersPage.getContent();

        Map<Long, EmailLog> latestByUserId = new HashMap<>();
        if (!pagedUsers.isEmpty()) {
            List<Long> userIds = pagedUsers.stream().map(User::getId).toList();
            for (EmailLog e : emailLogRepository.findByUserIdInAndEmailTypeOrderByCreatedAtDesc(
                    userIds, EmailNotificationService.TYPE_WELCOME)) {
                latestByUserId.putIfAbsent(e.getUserId(), e);
            }
        }

        List<Map<String, Object>> rows = pagedUsers.stream()
                .map(u -> {
                    Optional<EmailLog> latestWelcome = Optional.ofNullable(latestByUserId.get(u.getId()));
                    Map<String, Object> row = new LinkedHashMap<>();
                    row.put("userId", u.getId());
                    row.put("name", u.getName());
                    row.put("email", u.getEmail());
                    row.put("welcomeEmailSent", u.isWelcomeEmailSent());
                    row.put("welcomeEmailSentAt", u.getWelcomeEmailSentAt() != null ? u.getWelcomeEmailSentAt().toString() : null);
                    row.put("latestEmailId", latestWelcome.map(EmailLog::getEmailId).orElse(null));
                    row.put("latestStatus", latestWelcome.map(EmailLog::getDeliveryStatus).orElse(u.isWelcomeEmailSent() ? "SENT" : "NOT_SENT"));
                    row.put("retryCount", latestWelcome.map(EmailLog::getRetryCount).orElse(0));
                    return row;
                })
                .toList();

        return ResponseEntity.ok(Map.of(
                "success", true,
                "users", rows,
                "totalElements", usersPage.getTotalElements(),
                "totalPages", usersPage.getTotalPages()));
    }

    @GetMapping("/emails")
    public ResponseEntity<?> listEmails(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(value = "q", required = false) String q,
            @RequestParam(value = "type", required = false) String type,
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "200") int size,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authorizeAdmin(authHeader, request);
        if (authError != null) return authError;

        String query = q != null ? q.trim() : "";
        String typeFilter = (type != null && !type.trim().isEmpty() && !"ALL".equalsIgnoreCase(type.trim()))
                ? type.trim()
                : null;
        String statusFilter = status != null ? status.trim() : "";
        Collection<String> statuses = null;
        if (!statusFilter.isEmpty() && !"ALL".equalsIgnoreCase(statusFilter)) {
            if ("FAILED_OR_RETRY".equalsIgnoreCase(statusFilter)) {
                statuses = List.of(EmailNotificationService.STATUS_FAILED, EmailNotificationService.STATUS_RETRY_SCHEDULED);
            } else {
                statuses = List.of(statusFilter.toUpperCase(Locale.ROOT));
            }
        }

        int safePage = Math.max(0, page);
        int safeSize = Math.min(200, Math.max(1, size));
        Page<EmailLog> emailPage = emailLogRepository.searchEmailLogs(
                query.isEmpty() ? null : query,
                typeFilter,
                statuses,
                PageRequest.of(safePage, safeSize));
        List<Map<String, Object>> logs = emailPage.getContent().stream()
                .map(e -> toEmailLogDto(e, false))
                .toList();

        return ResponseEntity.ok(Map.of(
                "success", true,
                "emails", logs,
                "totalElements", emailPage.getTotalElements(),
                "totalPages", emailPage.getTotalPages()));
    }

    @GetMapping("/emails/{emailId}")
    public ResponseEntity<?> getEmailDetail(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long emailId,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authorizeAdmin(authHeader, request);
        if (authError != null) return authError;

        Optional<EmailLog> opt = emailLogRepository.findById(emailId);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Email log not found."));
        }
        return ResponseEntity.ok(Map.of("success", true, "email", toEmailLogDto(opt.get(), true)));
    }

    @PostMapping("/emails/{emailId}/retry")
    public ResponseEntity<?> retryEmail(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long emailId,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authorizeAdmin(authHeader, request);
        if (authError != null) return authError;

        EmailLog updated = emailNotificationService.retryEmailNow(emailId);
        if (updated == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Email log not found."));
        }
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Email retry executed (" + updated.getDeliveryStatus() + ").",
                "email", toEmailLogDto(updated, false)
        ));
    }

    @GetMapping("/tickets")
    public ResponseEntity<?> listTickets(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(value = "q", required = false) String q,
            @RequestParam(value = "status", required = false) String status,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authorizeAdmin(authHeader, request);
        if (authError != null) return authError;

        String cleanQuery = (q != null && !q.trim().isEmpty()) ? q.trim() : null;
        String cleanStatus = (status != null && !status.trim().isEmpty() && !"ALL".equalsIgnoreCase(status.trim()))
                ? status.trim()
                : null;

        List<Map<String, Object>> list = supportTicketRepository.searchTickets(
                        cleanStatus, cleanQuery, PageRequest.of(0, 200))
                .stream()
                .map(this::toAdminTicketDto)
                .toList();

        return ResponseEntity.ok(Map.of(
                "success", true,
                "tickets", list,
                "statuses", ALLOWED_TICKET_STATUSES
        ));
    }

    @PatchMapping("/tickets/{ticketId}")
    public ResponseEntity<?> updateTicket(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String ticketId,
            @RequestBody Map<String, String> payload,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authorizeAdmin(authHeader, request);
        if (authError != null) return authError;

        Optional<SupportTicket> ticketOpt = supportTicketRepository.findByTicketId(ticketId);
        if (ticketOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Support ticket not found."));
        }

        SupportTicket ticket = ticketOpt.get();
        if (payload.containsKey("status")) {
            String requestedStatus = payload.get("status");
            String matched = ALLOWED_TICKET_STATUSES.stream()
                    .filter(s -> s.equalsIgnoreCase(requestedStatus != null ? requestedStatus.trim() : ""))
                    .findFirst()
                    .orElse(null);
            if (matched == null) {
                return ResponseEntity.badRequest()
                        .body(Map.of("success", false, "error", "Invalid ticket status."));
            }
            ticket.setStatus(matched);
            if ("Resolved".equals(matched) || "Closed".equals(matched)) {
                if (ticket.getResolvedAt() == null) {
                    ticket.setResolvedAt(Instant.now());
                }
            } else {
                ticket.setResolvedAt(null);
            }
        }

        if (payload.containsKey("internalNotes")) {
            String notes = emailTemplateService.sanitizeBodyText(payload.get("internalNotes"));
            if (notes.length() > 4000) {
                notes = notes.substring(0, 4000);
            }
            ticket.setInternalNotes(notes);
        }

        SupportTicket saved = supportTicketRepository.save(ticket);
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Ticket updated.",
                "ticket", toAdminTicketDto(saved)
        ));
    }

    @GetMapping("/security/overview")
    public ResponseEntity<?> getSecurityOverview(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authorizeAdmin(authHeader, request);
        if (authError != null) return authError;

        return ResponseEntity.ok(Map.of(
                "success", true,
                "summary", securityMonitorService.getSecuritySummaryLast24h(),
                "events", securityMonitorService.getRecentEvents(50)
        ));
    }
}
