package com.loopiaz.controller;

import com.loopiaz.config.RequestIpResolver;
import com.loopiaz.model.PrivacyRequest;
import com.loopiaz.model.User;
import com.loopiaz.model.UserConsent;
import com.loopiaz.repository.PrivacyRequestRepository;
import com.loopiaz.repository.UserConsentRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.PrivacyConsentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/privacy")
public class PrivacyController {

    private final AuthService authService;
    private final PrivacyConsentService privacyConsentService;
    private final UserConsentRepository userConsentRepository;
    private final PrivacyRequestRepository privacyRequestRepository;
    private final RequestIpResolver requestIpResolver;

    public PrivacyController(
            AuthService authService,
            PrivacyConsentService privacyConsentService,
            UserConsentRepository userConsentRepository,
            PrivacyRequestRepository privacyRequestRepository,
            RequestIpResolver requestIpResolver) {
        this.authService = authService;
        this.privacyConsentService = privacyConsentService;
        this.userConsentRepository = userConsentRepository;
        this.privacyRequestRepository = privacyRequestRepository;
        this.requestIpResolver = requestIpResolver;
    }

    @GetMapping("/policies/current")
    public ResponseEntity<?> getCurrentPolicies() {
        return ResponseEntity.ok(Map.of(
                "success", true,
                "policies", privacyConsentService.getActivePoliciesSummary()));
    }

    @GetMapping("/me")
    public ResponseEntity<?> getMyPrivacyStatus(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        PrivacyConsentService.ConsentEvaluation evaluation = privacyConsentService.evaluateUserConsent(user.getId());
        List<Map<String, Object>> history = userConsentRepository.findByUserIdOrderByConsentTimestampDesc(user.getId())
                .stream()
                .map(privacyConsentService::toConsentDto)
                .toList();
        List<Map<String, Object>> requests = privacyRequestRepository.findByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(privacyConsentService::toPrivacyRequestDto)
                .toList();

        Map<String, Object> resp = new LinkedHashMap<>();
        resp.put("success", true);
        resp.put("consentRequired", evaluation.consentRequired());
        resp.put("consentStatus", evaluation.consentStatus());
        resp.put("currentPrivacyPolicyVersion", evaluation.currentPrivacyPolicyVersion());
        resp.put("currentTermsVersion", evaluation.currentTermsVersion());
        resp.put("acceptedPrivacyPolicyVersion", evaluation.acceptedPrivacyPolicyVersion());
        resp.put("acceptedTermsVersion", evaluation.acceptedTermsVersion());
        resp.put("consentTimestamp",
                evaluation.consentTimestamp() != null ? evaluation.consentTimestamp().toString() : null);
        resp.put("policyUpdateSummary", evaluation.policyUpdateSummary());
        resp.put("accountStatus", user.getAccountStatus());
        resp.put("consentHistory", history);
        resp.put("privacyRequests", requests);
        return ResponseEntity.ok(resp);
    }

    @GetMapping("/users/{targetUserId}/consents")
    public ResponseEntity<?> getUserConsentsScoped(
            @PathVariable Long targetUserId,
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        if (!Objects.equals(user.getId(), targetUserId) && !user.isAdmin()) {
            return authService.forbidden("You do not have permission to view another user's consent records.");
        }
        List<Map<String, Object>> history = userConsentRepository.findByUserIdOrderByConsentTimestampDesc(targetUserId)
                .stream()
                .map(privacyConsentService::toConsentDto)
                .toList();
        return ResponseEntity.ok(Map.of("success", true, "consentHistory", history));
    }

    @PostMapping("/consent/accept")
    @Transactional
    public ResponseEntity<?> acceptConsent(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        if (payload != null && payload.containsKey("userId")) {
            Long requestedUserId = parseLongSafe(payload.get("userId"));
            if (requestedUserId != null && !Objects.equals(requestedUserId, user.getId())) {
                return authService.forbidden("You cannot modify another user's consent record.");
            }
        }
        try {
            privacyConsentService.validateRegistrationConsent(payload);
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        }

        String source = payload != null && payload.get("source") != null
                ? String.valueOf(payload.get("source"))
                : "WEB_POLICY_UPDATE_MODAL";
        UserConsent consent = privacyConsentService.recordAcceptedConsent(
                user,
                source,
                requestIpResolver.resolveClientIp(request));

        return ResponseEntity.ok(Map.of(
                "success", true,
                "consent", privacyConsentService.toConsentDto(consent),
                "user", authService.toUserDto(user)));
    }

    @PostMapping("/consent/decline")
    @Transactional
    public ResponseEntity<?> declineConsent(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        if (payload != null && payload.containsKey("userId")) {
            Long requestedUserId = parseLongSafe(payload.get("userId"));
            if (requestedUserId != null && !Objects.equals(requestedUserId, user.getId())) {
                return authService.forbidden("You cannot modify another user's consent record.");
            }
        }

        String source = payload != null && payload.get("source") != null
                ? String.valueOf(payload.get("source"))
                : "WEB_POLICY_UPDATE_MODAL";
        UserConsent consent = privacyConsentService.recordDeclinedConsent(
                user,
                source,
                requestIpResolver.resolveClientIp(request));

        return ResponseEntity.ok(Map.of(
                "success", true,
                "consent", privacyConsentService.toConsentDto(consent),
                "user", authService.toUserDto(user)));
    }

    @GetMapping("/export")
    public ResponseEntity<?> exportMyData(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        Map<String, Object> export = privacyConsentService.exportUserData(
                user,
                requestIpResolver.resolveClientIp(request));
        return ResponseEntity.ok(Map.of("success", true, "export", export));
    }

    @PostMapping("/requests")
    public ResponseEntity<?> submitPrivacyRequest(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        if (payload != null && payload.containsKey("userId")) {
            Long requestedUserId = parseLongSafe(payload.get("userId"));
            if (requestedUserId != null && !Objects.equals(requestedUserId, user.getId())) {
                return authService.forbidden("You cannot submit privacy requests on behalf of another user.");
            }
        }
        String requestType = payload != null && payload.get("requestType") != null
                ? String.valueOf(payload.get("requestType"))
                : "";
        String details = payload != null && payload.get("details") != null
                ? String.valueOf(payload.get("details"))
                : "";

        try {
            PrivacyRequest created = privacyConsentService.submitPrivacyRequest(
                    user,
                    requestType,
                    details,
                    requestIpResolver.resolveClientIp(request));
            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                    "success", true,
                    "request", privacyConsentService.toPrivacyRequestDto(created)));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        }
    }

    @PostMapping("/account/close")
    @Transactional
    public ResponseEntity<?> closeAccount(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody(required = false) Map<String, Object> payload,
            HttpServletRequest request,
            HttpServletResponse response) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        String reason = payload != null && payload.get("reason") != null
                ? String.valueOf(payload.get("reason"))
                : "";
        PrivacyRequest closure = privacyConsentService.closeAccountOnDecline(
                user,
                reason,
                requestIpResolver.resolveClientIp(request));
        authService.revokeAllUserSessions(user);
        authService.clearAuthCookies(response);

        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Your account has been closed and all active sessions have been signed out.",
                "request", privacyConsentService.toPrivacyRequestDto(closure)));
    }

    private static Long parseLongSafe(Object val) {
        if (val == null) return null;
        String s = String.valueOf(val).trim();
        if (!s.matches("-?\\d{1,18}")) {
            return null;
        }
        return Long.parseLong(s);
    }
}
