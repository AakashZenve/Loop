package com.loopiaz.service;

import com.loopiaz.model.PolicyVersion;
import com.loopiaz.model.PrivacyRequest;
import com.loopiaz.model.User;
import com.loopiaz.model.UserConsent;
import com.loopiaz.repository.PolicyVersionRepository;
import com.loopiaz.repository.PrivacyRequestRepository;
import com.loopiaz.repository.StudioProfileRepository;
import com.loopiaz.repository.UserConsentRepository;
import com.loopiaz.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.*;

@Service
@SuppressWarnings("null")
public class PrivacyConsentService {

    public static final String POLICY_PRIVACY = "PRIVACY_POLICY";
    public static final String POLICY_TERMS = "TERMS_AND_CONDITIONS";
    public static final String POLICY_DATA_SECURITY = "DATA_SECURITY_POLICY";
    public static final String POLICY_USER_RIGHTS = "USER_RIGHTS_POLICY";

    public static final Set<String> VALID_POLICY_TYPES = Set.of(
            POLICY_PRIVACY,
            POLICY_TERMS,
            POLICY_DATA_SECURITY,
            POLICY_USER_RIGHTS
    );

    public static final Set<String> VALID_REQUEST_TYPES = Set.of(
            "DATA_ACCESS",
            "DATA_CORRECTION",
            "DATA_EXPORT",
            "ACCOUNT_DELETION",
            "CONSENT_DECLINE_CLOSURE"
    );

    public static final Set<String> VALID_REQUEST_STATUSES = Set.of(
            "PENDING",
            "IN_REVIEW",
            "COMPLETED",
            "REJECTED"
    );

    public static final String DEFAULT_VERSION = "1.0.0";

    private final PolicyVersionRepository policyVersionRepository;
    private final UserConsentRepository userConsentRepository;
    private final PrivacyRequestRepository privacyRequestRepository;
    private final UserRepository userRepository;
    private final StudioProfileRepository studioProfileRepository;
    private final SecurityMonitorService securityMonitorService;

    public PrivacyConsentService(
            PolicyVersionRepository policyVersionRepository,
            UserConsentRepository userConsentRepository,
            PrivacyRequestRepository privacyRequestRepository,
            UserRepository userRepository,
            StudioProfileRepository studioProfileRepository,
            SecurityMonitorService securityMonitorService) {
        this.policyVersionRepository = policyVersionRepository;
        this.userConsentRepository = userConsentRepository;
        this.privacyRequestRepository = privacyRequestRepository;
        this.userRepository = userRepository;
        this.studioProfileRepository = studioProfileRepository;
        this.securityMonitorService = securityMonitorService;
    }

    @Transactional
    public void ensureInitialPolicyVersions() {
        ensurePolicySeed(POLICY_PRIVACY, "Loopiaz Privacy Policy",
                "Initial release of the Loopiaz Privacy Policy describing personal data collection, processing, storage, and user controls.");
        ensurePolicySeed(POLICY_TERMS, "Loopiaz Terms & Conditions",
                "Initial release of the Loopiaz Terms & Conditions governing platform accounts, portfolio content, and casting/crew interactions.");
        ensurePolicySeed(POLICY_DATA_SECURITY, "Data Security & Protection Policy",
                "Initial release of the Data Security & Protection Policy documenting verified technical safeguards implemented in Loopiaz.");
        ensurePolicySeed(POLICY_USER_RIGHTS, "User Rights & Consent Policy",
                "Initial release of the User Rights & Consent Policy detailing explicit consent, access, correction, export, and account deletion rights.");
    }

    private void ensurePolicySeed(String policyType, String title, String summary) {
        if (policyVersionRepository.findFirstByPolicyTypeAndActiveTrueOrderByEffectiveAtDesc(policyType).isEmpty()) {
            PolicyVersion pv = new PolicyVersion();
            pv.setPolicyType(policyType);
            pv.setVersion(DEFAULT_VERSION);
            pv.setTitle(title);
            pv.setSummaryOfChanges(summary);
            pv.setMaterialUpdate(true);
            pv.setActive(true);
            pv.setEffectiveAt(Instant.now());
            pv.setCreatedAt(Instant.now());
            policyVersionRepository.save(pv);
        }
    }

    public PolicyVersion getActivePolicy(String policyType) {
        ensureInitialPolicyVersions();
        return policyVersionRepository.findFirstByPolicyTypeAndActiveTrueOrderByEffectiveAtDesc(policyType)
                .orElseThrow(() -> new IllegalStateException("Active policy not found for " + policyType));
    }

    public Map<String, Object> getActivePoliciesSummary() {
        ensureInitialPolicyVersions();
        Map<String, Object> policies = new LinkedHashMap<>();
        for (String type : List.of(POLICY_PRIVACY, POLICY_TERMS, POLICY_DATA_SECURITY, POLICY_USER_RIGHTS)) {
            PolicyVersion pv = getActivePolicy(type);
            policies.put(type, toPolicyDto(pv));
        }
        return policies;
    }

    public Map<String, Object> toPolicyDto(PolicyVersion pv) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", pv.getId());
        dto.put("policyType", pv.getPolicyType());
        dto.put("version", pv.getVersion());
        dto.put("title", pv.getTitle());
        dto.put("summaryOfChanges", pv.getSummaryOfChanges() != null ? pv.getSummaryOfChanges() : "");
        dto.put("materialUpdate", pv.isMaterialUpdate());
        dto.put("active", pv.isActive());
        dto.put("effectiveAt", pv.getEffectiveAt() != null ? pv.getEffectiveAt().toString() : null);
        dto.put("createdAt", pv.getCreatedAt() != null ? pv.getCreatedAt().toString() : null);
        return dto;
    }

    public Map<String, Object> toConsentDto(UserConsent c) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("consentId", c.getConsentId());
        dto.put("userId", c.getUserId());
        dto.put("privacyPolicyVersion", c.getPrivacyPolicyVersion());
        dto.put("termsVersion", c.getTermsVersion());
        dto.put("consentStatus", c.getConsentStatus());
        dto.put("consentTimestamp", c.getConsentTimestamp() != null ? c.getConsentTimestamp().toString() : null);
        dto.put("consentSource", c.getConsentSource());
        dto.put("createdAt", c.getCreatedAt() != null ? c.getCreatedAt().toString() : null);
        dto.put("updatedAt", c.getUpdatedAt() != null ? c.getUpdatedAt().toString() : null);
        return dto;
    }

    public Map<String, Object> toPrivacyRequestDto(PrivacyRequest r) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("requestId", r.getRequestId());
        dto.put("userId", r.getUserId());
        dto.put("requestType", r.getRequestType());
        dto.put("status", r.getStatus());
        dto.put("details", r.getDetails() != null ? r.getDetails() : "");
        dto.put("adminNotes", r.getAdminNotes() != null ? r.getAdminNotes() : "");
        dto.put("resolvedAt", r.getResolvedAt() != null ? r.getResolvedAt().toString() : null);
        dto.put("createdAt", r.getCreatedAt() != null ? r.getCreatedAt().toString() : null);
        dto.put("updatedAt", r.getUpdatedAt() != null ? r.getUpdatedAt().toString() : null);
        return dto;
    }

    /**
     * Independently validates registration consent payload on the server side.
     */
    public void validateRegistrationConsent(Map<String, ?> payload) {
        if (payload == null) {
            throw new IllegalArgumentException(
                    "You must read and agree to the Privacy Policy and Terms & Conditions before registering.");
        }
        Object rawAccepted = payload.get("consentAccepted");
        boolean accepted = Boolean.TRUE.equals(rawAccepted)
                || (rawAccepted instanceof String s && "true".equalsIgnoreCase(s.trim()));
        if (!accepted) {
            throw new IllegalArgumentException(
                    "You must read and agree to the Privacy Policy and Terms & Conditions before registering.");
        }

        PolicyVersion activePrivacy = getActivePolicy(POLICY_PRIVACY);
        PolicyVersion activeTerms = getActivePolicy(POLICY_TERMS);

        Object rawPrivacyVer = payload.get("privacyPolicyVersion");
        if (rawPrivacyVer instanceof String pv && !pv.isBlank() && !pv.trim().equals(activePrivacy.getVersion())) {
            throw new IllegalArgumentException(
                    "The Privacy Policy version has been updated to v" + activePrivacy.getVersion()
                            + ". Please review the latest policy before registering.");
        }
        Object rawTermsVer = payload.get("termsVersion");
        if (rawTermsVer instanceof String tv && !tv.isBlank() && !tv.trim().equals(activeTerms.getVersion())) {
            throw new IllegalArgumentException(
                    "The Terms & Conditions version has been updated to v" + activeTerms.getVersion()
                            + ". Please review the latest terms before registering.");
        }
    }

    @Transactional
    public UserConsent recordAcceptedConsent(User user, String source, String clientIp) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User account must exist before recording consent.");
        }
        PolicyVersion activePrivacy = getActivePolicy(POLICY_PRIVACY);
        PolicyVersion activeTerms = getActivePolicy(POLICY_TERMS);

        // Prevent duplicate ACCEPTED records for the exact same policy + terms versions
        Optional<UserConsent> existingLatest = userConsentRepository
                .findFirstByUserIdAndConsentStatusOrderByConsentTimestampDesc(user.getId(), "ACCEPTED");
        if (existingLatest.isPresent()) {
            UserConsent latest = existingLatest.get();
            if (activePrivacy.getVersion().equals(latest.getPrivacyPolicyVersion())
                    && activeTerms.getVersion().equals(latest.getTermsVersion())) {
                return latest;
            }
        }

        Instant now = Instant.now();
        UserConsent consent = new UserConsent();
        consent.setUserId(user.getId());
        consent.setPrivacyPolicyVersion(activePrivacy.getVersion());
        consent.setTermsVersion(activeTerms.getVersion());
        consent.setConsentStatus("ACCEPTED");
        consent.setConsentTimestamp(now);
        consent.setConsentSource(source != null && !source.isBlank() ? source.trim() : "WEB");
        consent.setCreatedAt(now);
        consent.setUpdatedAt(now);
        consent = userConsentRepository.save(consent);

        securityMonitorService.recordEvent(
                "CONSENT_ACCEPTED",
                "INFO",
                user.getId(),
                clientIp,
                "privacy:" + activePrivacy.getVersion() + ",terms:" + activeTerms.getVersion(),
                "Explicit consent recorded via " + consent.getConsentSource());

        return consent;
    }

    @Transactional
    public UserConsent recordDeclinedConsent(User user, String source, String clientIp) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("User account is required.");
        }
        PolicyVersion activePrivacy = getActivePolicy(POLICY_PRIVACY);
        PolicyVersion activeTerms = getActivePolicy(POLICY_TERMS);

        Instant now = Instant.now();
        UserConsent consent = new UserConsent();
        consent.setUserId(user.getId());
        consent.setPrivacyPolicyVersion(activePrivacy.getVersion());
        consent.setTermsVersion(activeTerms.getVersion());
        consent.setConsentStatus("DECLINED");
        consent.setConsentTimestamp(now);
        consent.setConsentSource(source != null && !source.isBlank() ? source.trim() : "WEB_POLICY_UPDATE_MODAL");
        consent.setCreatedAt(now);
        consent.setUpdatedAt(now);
        consent = userConsentRepository.save(consent);

        securityMonitorService.recordEvent(
                "CONSENT_DECLINED",
                "WARN",
                user.getId(),
                clientIp,
                "privacy:" + activePrivacy.getVersion() + ",terms:" + activeTerms.getVersion(),
                "User declined updated policy consent via " + consent.getConsentSource());

        return consent;
    }

    public ConsentEvaluation evaluateUserConsent(Long userId) {
        PolicyVersion activePrivacy = getActivePolicy(POLICY_PRIVACY);
        PolicyVersion activeTerms = getActivePolicy(POLICY_TERMS);

        if (userId == null) {
            return new ConsentEvaluation(true, "PENDING_CONSENT", activePrivacy.getVersion(), activeTerms.getVersion(),
                    null, null, null, activePrivacy.getSummaryOfChanges());
        }

        Optional<UserConsent> latestAny = userConsentRepository.findFirstByUserIdOrderByConsentTimestampDesc(userId);
        Optional<UserConsent> latestAccepted = userConsentRepository
                .findFirstByUserIdAndConsentStatusOrderByConsentTimestampDesc(userId, "ACCEPTED");

        if (latestAccepted.isEmpty()) {
            String status = latestAny.map(UserConsent::getConsentStatus).orElse("PENDING_CONSENT");
            return new ConsentEvaluation(
                    true,
                    "DECLINED".equals(status) ? "DECLINED" : "PENDING_CONSENT",
                    activePrivacy.getVersion(),
                    activeTerms.getVersion(),
                    null,
                    null,
                    latestAny.map(UserConsent::getConsentTimestamp).orElse(null),
                    activePrivacy.getSummaryOfChanges());
        }

        UserConsent accepted = latestAccepted.get();
        boolean privacyMatches = activePrivacy.getVersion().equals(accepted.getPrivacyPolicyVersion());
        boolean termsMatches = activeTerms.getVersion().equals(accepted.getTermsVersion());

        boolean requiresFreshConsent = (!privacyMatches && activePrivacy.isMaterialUpdate())
                || (!termsMatches && activeTerms.isMaterialUpdate());

        // If user explicitly declined after their older acceptance, keep consentRequired = true
        if (latestAny.isPresent() && "DECLINED".equals(latestAny.get().getConsentStatus())
                && latestAny.get().getConsentTimestamp().isAfter(accepted.getConsentTimestamp())) {
            requiresFreshConsent = true;
        }

        String effectiveStatus;
        if (!requiresFreshConsent) {
            effectiveStatus = "ACCEPTED";
        } else if (latestAny.isPresent() && "DECLINED".equals(latestAny.get().getConsentStatus())) {
            effectiveStatus = "DECLINED";
        } else {
            effectiveStatus = "PENDING_CONSENT";
        }

        return new ConsentEvaluation(
                requiresFreshConsent,
                effectiveStatus,
                activePrivacy.getVersion(),
                activeTerms.getVersion(),
                accepted.getPrivacyPolicyVersion(),
                accepted.getTermsVersion(),
                accepted.getConsentTimestamp(),
                activePrivacy.getSummaryOfChanges());
    }

    @Transactional
    public PolicyVersion publishPolicyVersion(
            String policyType,
            String version,
            String title,
            String summaryOfChanges,
            boolean materialUpdate,
            Long adminUserId,
            String clientIp) {
        if (policyType == null || !VALID_POLICY_TYPES.contains(policyType.trim().toUpperCase(Locale.ROOT))) {
            throw new IllegalArgumentException("Invalid policyType. Must be one of: " + VALID_POLICY_TYPES);
        }
        String normalizedType = policyType.trim().toUpperCase(Locale.ROOT);
        if (version == null || version.trim().isEmpty() || version.trim().length() > 32) {
            throw new IllegalArgumentException("Valid policy version (1-32 characters) is required.");
        }
        String normalizedVersion = version.trim();
        if (policyVersionRepository.findByPolicyTypeAndVersion(normalizedType, normalizedVersion).isPresent()) {
            throw new IllegalArgumentException("Version " + normalizedVersion + " already exists for " + normalizedType + ".");
        }
        if (summaryOfChanges == null || summaryOfChanges.trim().isEmpty()) {
            throw new IllegalArgumentException("Summary of changes is required when publishing a policy update.");
        }

        // Deactivate previous active versions while preserving full history
        List<PolicyVersion> existing = policyVersionRepository.findByPolicyTypeOrderByEffectiveAtDesc(normalizedType);
        for (PolicyVersion pv : existing) {
            if (pv.isActive()) {
                pv.setActive(false);
                policyVersionRepository.save(pv);
            }
        }

        Instant now = Instant.now();
        PolicyVersion created = new PolicyVersion();
        created.setPolicyType(normalizedType);
        created.setVersion(normalizedVersion);
        created.setTitle(title != null && !title.isBlank() ? title.trim() : normalizedType.replace('_', ' '));
        created.setSummaryOfChanges(summaryOfChanges.trim());
        created.setMaterialUpdate(materialUpdate);
        created.setEffectiveAt(now);
        created.setPublishedByUserId(adminUserId);
        created.setActive(true);
        created.setCreatedAt(now);
        created = policyVersionRepository.save(created);

        securityMonitorService.recordEvent(
                "POLICY_VERSION_PUBLISHED",
                "INFO",
                adminUserId,
                clientIp,
                normalizedType + ":" + normalizedVersion,
                "Published policy update (material=" + materialUpdate + ")");

        return created;
    }

    @Transactional
    public PrivacyRequest submitPrivacyRequest(User user, String requestType, String details, String clientIp) {
        if (user == null || user.getId() == null) {
            throw new IllegalArgumentException("Authentication required.");
        }
        if (requestType == null || !VALID_REQUEST_TYPES.contains(requestType.trim().toUpperCase(Locale.ROOT))) {
            throw new IllegalArgumentException("Invalid privacy request type.");
        }
        String normalizedType = requestType.trim().toUpperCase(Locale.ROOT);
        String safeDetails = details != null ? details.trim() : "";
        if (safeDetails.length() > 2000) {
            safeDetails = safeDetails.substring(0, 2000);
        }

        Instant now = Instant.now();
        PrivacyRequest req = new PrivacyRequest();
        req.setUserId(user.getId());
        req.setRequestType(normalizedType);
        req.setStatus("PENDING");
        req.setDetails(safeDetails);
        req.setCreatedAt(now);
        req.setUpdatedAt(now);
        req = privacyRequestRepository.save(req);

        if ("ACCOUNT_DELETION".equals(normalizedType) && "ACTIVE".equalsIgnoreCase(user.getAccountStatus())) {
            user.setAccountStatus("PENDING_DELETION");
            userRepository.save(user);
        }

        securityMonitorService.recordEvent(
                "PRIVACY_REQUEST_SUBMITTED",
                "INFO",
                user.getId(),
                clientIp,
                req.getRequestId(),
                "Submitted privacy request type: " + normalizedType);

        return req;
    }

    public Map<String, Object> exportUserData(User user, String clientIp) {
        Map<String, Object> export = new LinkedHashMap<>();
        export.put("exportedAt", Instant.now().toString());

        Map<String, Object> account = new LinkedHashMap<>();
        account.put("userId", user.getId());
        account.put("name", user.getName());
        account.put("email", user.getEmail());
        account.put("phone", user.getPhone());
        account.put("bio", user.getBio());
        account.put("location", user.getLocation());
        account.put("languages", user.getLanguages());
        account.put("role", user.getRole());
        account.put("department", user.getDepartment());
        account.put("accountStatus", user.getAccountStatus());
        export.put("account", account);

        studioProfileRepository.findByUserId(user.getId()).ifPresent(profile -> {
            Map<String, Object> studio = new LinkedHashMap<>();
            studio.put("pageLink", profile.getPageLink());
            studio.put("primaryRole", profile.getPrimaryRole());
            studio.put("location", profile.getLocation());
            studio.put("availableForWork", profile.isAvailableForWork());
            studio.put("publishInDiscover", profile.isPublishInDiscover());
            export.put("studioProfile", studio);
        });

        List<Map<String, Object>> consents = userConsentRepository.findByUserIdOrderByConsentTimestampDesc(user.getId())
                .stream()
                .map(this::toConsentDto)
                .toList();
        export.put("consentHistory", consents);

        List<Map<String, Object>> requests = privacyRequestRepository.findByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(this::toPrivacyRequestDto)
                .toList();
        export.put("privacyRequests", requests);

        securityMonitorService.recordEvent(
                "PRIVACY_DATA_EXPORT",
                "INFO",
                user.getId(),
                clientIp,
                "user:" + user.getId(),
                "User exported personal data and consent history");

        return export;
    }

    @Transactional
    public PrivacyRequest closeAccountOnDecline(User user, String reason, String clientIp) {
        user.setAccountStatus("CLOSED");
        userRepository.save(user);

        Instant now = Instant.now();
        PrivacyRequest req = new PrivacyRequest();
        req.setUserId(user.getId());
        req.setRequestType("CONSENT_DECLINE_CLOSURE");
        req.setStatus("COMPLETED");
        req.setDetails(reason != null && !reason.isBlank()
                ? reason.trim()
                : "Account closed after declining updated Privacy Policy / Terms.");
        req.setResolvedAt(now);
        req.setCreatedAt(now);
        req.setUpdatedAt(now);
        req = privacyRequestRepository.save(req);

        securityMonitorService.recordEvent(
                "ACCOUNT_CLOSED",
                "WARN",
                user.getId(),
                clientIp,
                req.getRequestId(),
                "Account closed by user via privacy/consent workflow");

        return req;
    }

    public record ConsentEvaluation(
            boolean consentRequired,
            String consentStatus,
            String currentPrivacyPolicyVersion,
            String currentTermsVersion,
            String acceptedPrivacyPolicyVersion,
            String acceptedTermsVersion,
            Instant consentTimestamp,
            String policyUpdateSummary) {
    }
}
