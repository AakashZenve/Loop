package com.loopiaz.controller;

import com.loopiaz.config.RequestIpResolver;
import com.loopiaz.model.PolicyVersion;
import com.loopiaz.model.PrivacyRequest;
import com.loopiaz.model.User;
import com.loopiaz.model.UserConsent;
import com.loopiaz.repository.PolicyVersionRepository;
import com.loopiaz.repository.PrivacyRequestRepository;
import com.loopiaz.repository.UserConsentRepository;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.PrivacyConsentService;
import com.loopiaz.service.SecurityMonitorService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/admin/privacy")
@SuppressWarnings("null")
public class AdminPrivacyController {

    private final AuthService authService;
    private final PrivacyConsentService privacyConsentService;
    private final UserRepository userRepository;
    private final UserConsentRepository userConsentRepository;
    private final PolicyVersionRepository policyVersionRepository;
    private final PrivacyRequestRepository privacyRequestRepository;
    private final SecurityMonitorService securityMonitorService;
    private final RequestIpResolver requestIpResolver;

    public AdminPrivacyController(
            AuthService authService,
            PrivacyConsentService privacyConsentService,
            UserRepository userRepository,
            UserConsentRepository userConsentRepository,
            PolicyVersionRepository policyVersionRepository,
            PrivacyRequestRepository privacyRequestRepository,
            SecurityMonitorService securityMonitorService,
            RequestIpResolver requestIpResolver) {
        this.authService = authService;
        this.privacyConsentService = privacyConsentService;
        this.userRepository = userRepository;
        this.userConsentRepository = userConsentRepository;
        this.policyVersionRepository = policyVersionRepository;
        this.privacyRequestRepository = privacyRequestRepository;
        this.securityMonitorService = securityMonitorService;
        this.requestIpResolver = requestIpResolver;
    }

    @GetMapping("/overview")
    public ResponseEntity<?> getConsentOverview(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(value = "q", required = false) String query,
            @RequestParam(value = "status", required = false) String statusFilter,
            @RequestParam(value = "version", required = false) String versionFilter,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authService.authorizeAdminPrincipal(authHeader, request);
        if (authError != null) return authError;

        privacyConsentService.ensureInitialPolicyVersions();
        PolicyVersion activePrivacy = privacyConsentService.getActivePolicy(PrivacyConsentService.POLICY_PRIVACY);
        PolicyVersion activeTerms = privacyConsentService.getActivePolicy(PrivacyConsentService.POLICY_TERMS);

        List<User> allUsers = userRepository.findAll();
        Map<Long, User> userById = new HashMap<>();
        for (User u : allUsers) {
            userById.put(u.getId(), u);
        }

        int acceptedCurrentCount = 0;
        int pendingConsentCount = 0;
        int declinedCount = 0;

        List<Map<String, Object>> userConsentSummary = new ArrayList<>();
        String q = query != null ? query.trim().toLowerCase(Locale.ROOT) : "";
        String sf = statusFilter != null ? statusFilter.trim().toUpperCase(Locale.ROOT) : "ALL";
        String vf = versionFilter != null ? versionFilter.trim() : "ALL";

        for (User u : allUsers) {
            PrivacyConsentService.ConsentEvaluation eval = privacyConsentService.evaluateUserConsent(u.getId());
            if (!eval.consentRequired() && "ACCEPTED".equals(eval.consentStatus())) {
                acceptedCurrentCount++;
            } else if ("DECLINED".equals(eval.consentStatus())) {
                declinedCount++;
            } else {
                pendingConsentCount++;
            }

            boolean matchesQuery = q.isEmpty()
                    || (u.getName() != null && u.getName().toLowerCase(Locale.ROOT).contains(q))
                    || (u.getEmail() != null && u.getEmail().toLowerCase(Locale.ROOT).contains(q))
                    || String.valueOf(u.getId()).equals(q);
            boolean matchesStatus = "ALL".equals(sf) || sf.isEmpty() || sf.equals(eval.consentStatus());
            boolean matchesVersion = "ALL".equals(vf) || vf.isEmpty()
                    || vf.equals(eval.acceptedPrivacyPolicyVersion());

            if (matchesQuery && matchesStatus && matchesVersion) {
                Map<String, Object> row = new LinkedHashMap<>();
                row.put("userId", u.getId());
                row.put("displayName", u.getName());
                row.put("maskedEmail", SecurityMonitorService.maskEmail(u.getEmail()));
                row.put("accountStatus", u.getAccountStatus());
                row.put("consentStatus", eval.consentStatus());
                row.put("consentRequired", eval.consentRequired());
                row.put("acceptedPrivacyPolicyVersion", eval.acceptedPrivacyPolicyVersion());
                row.put("acceptedTermsVersion", eval.acceptedTermsVersion());
                row.put("consentTimestamp", eval.consentTimestamp() != null ? eval.consentTimestamp().toString() : null);
                userConsentSummary.add(row);
            }
        }

        List<Map<String, Object>> consentHistory = new ArrayList<>();
        for (UserConsent c : userConsentRepository.findAllByOrderByConsentTimestampDesc()) {
            User u = userById.get(c.getUserId());
            boolean matchesQuery = q.isEmpty()
                    || c.getConsentId().toLowerCase(Locale.ROOT).contains(q)
                    || String.valueOf(c.getUserId()).equals(q)
                    || (u != null && u.getName() != null && u.getName().toLowerCase(Locale.ROOT).contains(q));
            boolean matchesStatus = "ALL".equals(sf) || sf.isEmpty() || sf.equals(c.getConsentStatus());
            boolean matchesVersion = "ALL".equals(vf) || vf.isEmpty() || vf.equals(c.getPrivacyPolicyVersion());

            if (matchesQuery && matchesStatus && matchesVersion) {
                Map<String, Object> item = new LinkedHashMap<>(privacyConsentService.toConsentDto(c));
                item.put("maskedEmail", u != null ? SecurityMonitorService.maskEmail(u.getEmail()) : "");
                item.put("displayName", u != null ? u.getName() : "");
                consentHistory.add(item);
            }
        }

        List<Map<String, Object>> policyHistory = policyVersionRepository.findAllByOrderByEffectiveAtDesc()
                .stream()
                .map(privacyConsentService::toPolicyDto)
                .toList();

        List<Map<String, Object>> privacyRequests = privacyRequestRepository.findAllByOrderByCreatedAtDesc()
                .stream()
                .map(r -> {
                    Map<String, Object> item = new LinkedHashMap<>(privacyConsentService.toPrivacyRequestDto(r));
                    User u = userById.get(r.getUserId());
                    item.put("maskedEmail", u != null ? SecurityMonitorService.maskEmail(u.getEmail()) : "");
                    item.put("displayName", u != null ? u.getName() : "");
                    return item;
                })
                .toList();

        Map<String, Object> stats = new LinkedHashMap<>();
        stats.put("totalRegisteredUsers", allUsers.size());
        stats.put("acceptedCurrentPolicyUsers", acceptedCurrentCount);
        stats.put("pendingConsentUsers", pendingConsentCount);
        stats.put("declinedConsentUsers", declinedCount);
        stats.put("currentPrivacyPolicyVersion", activePrivacy.getVersion());
        stats.put("currentTermsVersion", activeTerms.getVersion());

        return ResponseEntity.ok(Map.of(
                "success", true,
                "stats", stats,
                "activePolicies", privacyConsentService.getActivePoliciesSummary(),
                "users", userConsentSummary,
                "consentHistory", consentHistory,
                "policyHistory", policyHistory,
                "privacyRequests", privacyRequests));
    }

    @PostMapping("/policies")
    public ResponseEntity<?> publishPolicyUpdate(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authService.authorizeAdminPrincipal(authHeader, request);
        if (authError != null) return authError;

        User admin = authService.authenticate(authHeader, request);
        String policyType = payload != null && payload.get("policyType") != null
                ? String.valueOf(payload.get("policyType"))
                : PrivacyConsentService.POLICY_PRIVACY;
        String version = payload != null && payload.get("version") != null
                ? String.valueOf(payload.get("version"))
                : "";
        String title = payload != null && payload.get("title") != null
                ? String.valueOf(payload.get("title"))
                : "";
        String summaryOfChanges = payload != null && payload.get("summaryOfChanges") != null
                ? String.valueOf(payload.get("summaryOfChanges"))
                : "";
        boolean materialUpdate = payload == null || !Boolean.FALSE.equals(payload.get("materialUpdate"));

        try {
            PolicyVersion created = privacyConsentService.publishPolicyVersion(
                    policyType,
                    version,
                    title,
                    summaryOfChanges,
                    materialUpdate,
                    admin != null ? admin.getId() : null,
                    requestIpResolver.resolveClientIp(request));
            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                    "success", true,
                    "policy", privacyConsentService.toPolicyDto(created)));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        }
    }

    @PatchMapping("/requests/{requestId}")
    @Transactional
    public ResponseEntity<?> updatePrivacyRequest(
            @PathVariable String requestId,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        ResponseEntity<Map<String, Object>> authError = authService.authorizeAdminPrincipal(authHeader, request);
        if (authError != null) return authError;

        User admin = authService.authenticate(authHeader, request);
        Optional<PrivacyRequest> reqOpt = privacyRequestRepository.findByRequestId(requestId);
        if (reqOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Privacy request not found."));
        }

        PrivacyRequest pr = reqOpt.get();
        String newStatus = payload != null && payload.get("status") != null
                ? String.valueOf(payload.get("status")).trim().toUpperCase(Locale.ROOT)
                : "";
        if (!PrivacyConsentService.VALID_REQUEST_STATUSES.contains(newStatus)) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Invalid status. Allowed: " + PrivacyConsentService.VALID_REQUEST_STATUSES));
        }

        pr.setStatus(newStatus);
        if (payload.containsKey("adminNotes")) {
            String notes = payload.get("adminNotes") != null ? String.valueOf(payload.get("adminNotes")).trim() : "";
            pr.setAdminNotes(notes.length() > 1000 ? notes.substring(0, 1000) : notes);
        }
        Instant now = Instant.now();
        pr.setUpdatedAt(now);
        if ("COMPLETED".equals(newStatus) || "REJECTED".equals(newStatus)) {
            pr.setResolvedAt(now);
        }
        pr = privacyRequestRepository.save(pr);

        if ("COMPLETED".equals(newStatus) && "ACCOUNT_DELETION".equals(pr.getRequestType())) {
            userRepository.findById(pr.getUserId()).ifPresent(target -> {
                target.setAccountStatus("CLOSED");
                userRepository.save(target);
                authService.revokeAllUserSessions(target);
            });
        }

        securityMonitorService.recordEvent(
                "ADMIN_PRIVACY_REQUEST_UPDATED",
                "INFO",
                admin != null ? admin.getId() : null,
                requestIpResolver.resolveClientIp(request),
                pr.getRequestId(),
                "Updated privacy request to status " + newStatus);

        return ResponseEntity.ok(Map.of(
                "success", true,
                "request", privacyConsentService.toPrivacyRequestDto(pr)));
    }
}
