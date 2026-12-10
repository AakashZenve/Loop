package com.loopiaz.controller;

import com.loopiaz.config.RequestIpResolver;
import com.loopiaz.model.SupportTicket;
import com.loopiaz.model.User;
import com.loopiaz.repository.SupportTicketRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.EmailNotificationService;
import com.loopiaz.service.EmailTemplateService;
import com.loopiaz.service.FileStorageService;
import com.loopiaz.service.RateLimiterService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.file.Path;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/support")
@SuppressWarnings("null")
public class SupportController {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final DateTimeFormatter TICKET_DATE_FMT =
            DateTimeFormatter.ofPattern("yyyyMMdd").withZone(ZoneOffset.UTC);

    public static final List<String> SUPPORT_CATEGORIES = List.of(
            "Account Issues",
            "Login Problems",
            "Payment Issues",
            "OTP Verification Issues",
            "Technical Problems",
            "Profile Issues",
            "General Enquiries",
            "Other"
    );

    private final SupportTicketRepository supportTicketRepository;
    private final AuthService authService;
    private final EmailTemplateService emailTemplateService;
    private final EmailNotificationService emailNotificationService;
    private final FileStorageService fileStorageService;
    private final RateLimiterService rateLimiterService;
    private final RequestIpResolver requestIpResolver;

    public SupportController(
            SupportTicketRepository supportTicketRepository,
            AuthService authService,
            EmailTemplateService emailTemplateService,
            EmailNotificationService emailNotificationService,
            FileStorageService fileStorageService,
            RateLimiterService rateLimiterService,
            RequestIpResolver requestIpResolver) {
        this.supportTicketRepository = supportTicketRepository;
        this.authService = authService;
        this.emailTemplateService = emailTemplateService;
        this.emailNotificationService = emailNotificationService;
        this.fileStorageService = fileStorageService;
        this.rateLimiterService = rateLimiterService;
        this.requestIpResolver = requestIpResolver;
    }

    public static Map<String, Object> toUserTicketDto(SupportTicket t) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", t.getId());
        dto.put("ticketId", t.getTicketId());
        dto.put("userId", t.getUserId());
        dto.put("name", t.getRequesterName());
        dto.put("email", t.getRequesterEmail());
        dto.put("subject", t.getSubject());
        dto.put("category", t.getCategory());
        dto.put("description", t.getDescription());
        dto.put("hasAttachment", t.getAttachmentReference() != null && !t.getAttachmentReference().isBlank());
        dto.put("attachmentName", t.getAttachmentOriginalName());
        dto.put("status", t.getStatus());
        dto.put("createdAt", t.getCreatedAt() != null ? t.getCreatedAt().toString() : null);
        dto.put("updatedAt", t.getUpdatedAt() != null ? t.getUpdatedAt().toString() : null);
        dto.put("resolvedAt", t.getResolvedAt() != null ? t.getResolvedAt().toString() : null);
        return dto;
    }

    @GetMapping("/config")
    public ResponseEntity<Map<String, Object>> getSupportConfig() {
        return ResponseEntity.ok(Map.of(
                "success", true,
                "projectName", emailTemplateService.getProjectName(),
                "supportEmail", emailTemplateService.getSupportEmail(),
                "categories", SUPPORT_CATEGORIES,
                "maxAttachmentMb", 10,
                "allowedExtensions", List.of("jpg", "jpeg", "png", "webp", "pdf", "txt")
        ));
    }

    @PostMapping(value = "/tickets", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> createTicketMultipart(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(value = "name", required = false) String name,
            @RequestParam(value = "email", required = false) String email,
            @RequestParam(value = "subject", required = false) String subject,
            @RequestParam(value = "category", required = false) String category,
            @RequestParam(value = "description", required = false) String description,
            @RequestParam(value = "attachment", required = false) MultipartFile attachment,
            HttpServletRequest request) {
        return processTicketSubmission(authHeader, name, email, subject, category, description, attachment, request);
    }

    @PostMapping(value = "/tickets", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> createTicketJson(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> payload,
            HttpServletRequest request) {
        return processTicketSubmission(
                authHeader,
                payload.get("name"),
                payload.get("email"),
                payload.get("subject"),
                payload.get("category"),
                payload.get("description"),
                null,
                request
        );
    }

    private ResponseEntity<?> processTicketSubmission(
            String authHeader,
            String rawName,
            String rawEmail,
            String rawSubject,
            String rawCategory,
            String rawDescription,
            MultipartFile attachment,
            HttpServletRequest request) {

        User authUser = null;
        if (authHeader != null && !authHeader.isBlank()) {
            authUser = authService.authenticate(authHeader, request);
            if (authUser == null) {
                return authService.unauthorized();
            }
        } else {
            authUser = authService.authenticate(null, request);
        }

        String rateKey = authUser != null
                ? "support:user:" + authUser.getId()
                : "support:ip:" + requestIpResolver.resolveClientIp(request);
        if (!rateLimiterService.tryConsume(rateKey)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of(
                            "success", false,
                            "error", "Too many support requests submitted in a short window. Please wait a few minutes and try again."
                    ));
        }

        String effectiveName = authUser != null ? authUser.getName() : rawName;
        String effectiveEmail = authUser != null ? authUser.getEmail() : rawEmail;

        if (emailTemplateService.containsHeaderInjection(effectiveName)
                || emailTemplateService.containsHeaderInjection(effectiveEmail)
                || emailTemplateService.containsHeaderInjection(rawSubject)
                || emailTemplateService.containsHeaderInjection(rawCategory)) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "error", "Invalid characters detected in support submission."));
        }

        String cleanName = emailTemplateService.sanitizeHeaderValue(effectiveName, "");
        String cleanEmail = emailTemplateService.sanitizeHeaderValue(effectiveEmail, "").toLowerCase(Locale.ROOT);
        String cleanSubject = emailTemplateService.sanitizeHeaderValue(rawSubject, "");
        String cleanCategory = normalizeCategory(emailTemplateService.sanitizeHeaderValue(rawCategory, ""));
        String cleanDescription = emailTemplateService.sanitizeBodyText(rawDescription);

        Map<String, String> fieldErrors = new LinkedHashMap<>();
        if (cleanName.isEmpty()) fieldErrors.put("name", "Name is required.");
        if (cleanEmail.isEmpty() || !EMAIL_PATTERN.matcher(cleanEmail).matches()) {
            fieldErrors.put("email", "Please enter a valid email address.");
        }
        if (cleanSubject.isEmpty() || cleanSubject.length() > 200) {
            fieldErrors.put("subject", "Subject is required (up to 200 characters).");
        }
        if (cleanCategory == null) {
            fieldErrors.put("category", "Please select a valid support category.");
        }
        if (cleanDescription.isEmpty() || cleanDescription.length() > 4000) {
            fieldErrors.put("description", "Issue description is required (up to 4000 characters).");
        }

        if (!fieldErrors.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", fieldErrors.values().iterator().next(),
                    "fieldErrors", fieldErrors
            ));
        }

        String ticketId = generateTicketId();
        FileStorageService.StoredSupportAttachment storedAttachment = null;
        if (attachment != null && !attachment.isEmpty()) {
            try {
                storedAttachment = fileStorageService.storeSupportAttachment(attachment, ticketId);
            } catch (IllegalArgumentException ex) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
            } catch (Exception ex) {
                return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                        .body(Map.of("success", false, "error", "Unable to process uploaded attachment safely."));
            }
        }

        SupportTicket ticket = new SupportTicket();
        ticket.setTicketId(ticketId);
        ticket.setUserId(authUser != null ? authUser.getId() : null);
        ticket.setRequesterName(cleanName);
        ticket.setRequesterEmail(cleanEmail);
        ticket.setSubject(cleanSubject);
        ticket.setCategory(cleanCategory);
        ticket.setDescription(cleanDescription);
        ticket.setStatus("Open");
        if (storedAttachment != null) {
            ticket.setAttachmentReference(storedAttachment.storageReference());
            ticket.setAttachmentOriginalName(storedAttachment.originalFilename());
            ticket.setAttachmentContentType(storedAttachment.mimeType());
        }

        SupportTicket saved = supportTicketRepository.save(ticket);
        emailNotificationService.enqueueSupportEmails(saved);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "message", "Support request submitted. Confirmation sent to " + cleanEmail + ".",
                "ticket", toUserTicketDto(saved)
        ));
    }

    @GetMapping("/tickets")
    public ResponseEntity<?> listMyTickets(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        List<Map<String, Object>> list = supportTicketRepository.findByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(SupportController::toUserTicketDto)
                .toList();
        return ResponseEntity.ok(Map.of("success", true, "tickets", list));
    }

    @GetMapping("/tickets/{ticketId}")
    public ResponseEntity<?> getTicketDetail(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String ticketId,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        Optional<SupportTicket> ticketOpt = supportTicketRepository.findByTicketId(ticketId);
        if (ticketOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Support ticket not found."));
        }
        SupportTicket ticket = ticketOpt.get();
        boolean isOwner = ticket.getUserId() != null && ticket.getUserId().equals(user.getId());
        if (!isOwner) {
            ResponseEntity<?> adminDenied = authService.authorizeAdminPrincipal(authHeader, request);
            if (adminDenied != null) {
                return adminDenied;
            }
        }
        return ResponseEntity.ok(Map.of("success", true, "ticket", toUserTicketDto(ticket)));
    }

    @GetMapping("/tickets/{ticketId}/attachment")
    public ResponseEntity<?> downloadAttachment(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable String ticketId,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        Optional<SupportTicket> ticketOpt = supportTicketRepository.findByTicketId(ticketId);
        if (ticketOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Support ticket not found."));
        }
        SupportTicket ticket = ticketOpt.get();
        boolean isOwner = ticket.getUserId() != null && ticket.getUserId().equals(user.getId());
        if (!isOwner) {
            ResponseEntity<?> adminDenied = authService.authorizeAdminPrincipal(authHeader, request);
            if (adminDenied != null) {
                return adminDenied;
            }
        }
        if (ticket.getAttachmentReference() == null || ticket.getAttachmentReference().isBlank()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "No attachment found for this ticket."));
        }
        Path path = fileStorageService.resolveSupportAttachmentPath(ticket.getAttachmentReference());
        if (path == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Attachment file could not be located."));
        }
        try {
            Resource resource = new UrlResource(path.toUri());
            String contentType = ticket.getAttachmentContentType() != null
                    ? ticket.getAttachmentContentType()
                    : MediaType.APPLICATION_OCTET_STREAM_VALUE;
            String downloadName = ticket.getAttachmentOriginalName() != null
                    ? ticket.getAttachmentOriginalName().replaceAll("[^A-Za-z0-9._ -]", "_")
                    : "attachment";
            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType(contentType))
                    .header("X-Content-Type-Options", "nosniff")
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + downloadName + "\"")
                    .body(resource);
        } catch (Exception ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("success", false, "error", "Unable to download attachment."));
        }
    }

    private String normalizeCategory(String input) {
        if (input == null || input.isBlank()) return null;
        for (String cat : SUPPORT_CATEGORIES) {
            if (cat.equalsIgnoreCase(input.trim())) {
                return cat;
            }
        }
        return null;
    }

    private String generateTicketId() {
        String datePart = TICKET_DATE_FMT.format(java.time.Instant.now());
        String randomPart = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase(Locale.ROOT);
        return "LPZ-" + datePart + "-" + randomPart;
    }
}
