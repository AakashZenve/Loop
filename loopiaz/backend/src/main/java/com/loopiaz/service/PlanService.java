package com.loopiaz.service;

import com.loopiaz.model.PlanRequest;
import com.loopiaz.model.User;
import com.loopiaz.repository.PlanRequestRepository;
import com.loopiaz.repository.UserRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
public class PlanService {

    public record PlanDefinition(
            String code,
            String name,
            String category,
            String monthlyPrice,
            String threeMonthPrice,
            long monthlyAmountPaise,
            long threeMonthAmountPaise
    ) {}

    public record PlanEntitlements(
            int galleryPhotoLimit,
            boolean customProfileLink,
            boolean analyticsDashboard,
            boolean priorityInSearch,
            boolean projectShortlists,
            boolean projectNotes,
            boolean teamMemberAccess,
            boolean reviewLinks,
            boolean setupServiceActive,
            String setupServiceType,
            String activeCreatorPlanCode,
            String activeWorkspacePlanCode
    ) {}

    public static final Map<String, PlanDefinition> PLAN_CATALOG = Map.of(
            "FREE_PAGE", new PlanDefinition("FREE_PAGE", "Free Page", "CREATOR_PLAN", "₹0", "₹0", 0L, 0L),
            "CREATOR_PRO", new PlanDefinition("CREATOR_PRO", "Creator Pro", "CREATOR_PLAN", "₹99", "₹199", 9900L, 19900L),
            "SETUP_SERVICE", new PlanDefinition("SETUP_SERVICE", "Setup service", "SETUP_SERVICE", "₹999", "₹199", 99900L, 19900L),
            "PRODUCTION_WORKSPACE", new PlanDefinition("PRODUCTION_WORKSPACE", "Production workspace", "WORKSPACE_PLAN", "₹2,999", "₹4,999", 299900L, 499900L)
    );

    private final PlanRequestRepository planRequestRepository;
    private final UserRepository userRepository;
    private final EmailNotificationService emailNotificationService;

    public PlanService(
            PlanRequestRepository planRequestRepository,
            UserRepository userRepository,
            EmailNotificationService emailNotificationService) {
        this.planRequestRepository = planRequestRepository;
        this.userRepository = userRepository;
        this.emailNotificationService = emailNotificationService;
    }

    public PlanDefinition getPlanDefinition(String rawCode) {
        return PLAN_CATALOG.get(normalizePlanCode(rawCode));
    }

    public String resolveBillingCycle(PlanDefinition def, String rawCycle) {
        if ("FREE_PAGE".equals(def.code())) return "forever";
        if ("threeMonths".equalsIgnoreCase(rawCycle) || "3months".equalsIgnoreCase(rawCycle)) {
            return "threeMonths";
        }
        return "SETUP_SERVICE".equals(def.code()) ? "one_time" : "monthly";
    }

    public long resolveAmountPaise(PlanDefinition def, String billingCycle) {
        return "threeMonths".equals(billingCycle) ? def.threeMonthAmountPaise() : def.monthlyAmountPaise();
    }

    public String resolveDisplayPrice(PlanDefinition def, String billingCycle) {
        if ("FREE_PAGE".equals(def.code())) return "₹0";
        return "threeMonths".equals(billingCycle) ? def.threeMonthPrice() : def.monthlyPrice();
    }

    public Optional<String> checkConflict(Long userId, PlanDefinition def, boolean allowSwitch) {
        return checkConflict(userId, def, allowSwitch, false);
    }

    public Optional<String> checkConflict(Long userId, PlanDefinition def, boolean allowSwitch, boolean renew) {
        List<PlanRequest> existing = refreshAndLoad(userId);
        if (renew) {
            return Optional.empty();
        }
        if ("SETUP_SERVICE".equals(def.code())) {
            boolean hasOpenSetup = existing.stream().anyMatch(r ->
                    "SETUP_SERVICE".equals(r.getCategory())
                            && ("PENDING".equals(r.getStatus()) || "APPROVED".equals(r.getStatus()) || "ACTIVE".equals(r.getStatus())));
            if (hasOpenSetup) {
                return Optional.of("You already have an active Setup service plan. Renew or manage it in My Subscription.");
            }
            return Optional.empty();
        }
        boolean activeSamePlan = existing.stream()
                .anyMatch(r -> def.code().equals(r.getPlanCode()) && "ACTIVE".equals(r.getStatus()));
        if (activeSamePlan) {
            return Optional.of(def.name() + " is already active on your account.");
        }
        Optional<PlanRequest> activeSameCategory = existing.stream()
                .filter(r -> def.category().equals(r.getCategory()) && "ACTIVE".equals(r.getStatus()))
                .findFirst();
        if (activeSameCategory.isPresent()) {
            PlanRequest conflict = activeSameCategory.get();
            if (!allowSwitch && !"FREE_PAGE".equals(conflict.getPlanCode())) {
                return Optional.of("You already have an active plan (" + conflict.getPlanName() + ") in this category. Cancel it first or confirm switching plans.");
            }
        }
        return Optional.empty();
    }

    @Transactional
    public PlanRequest createPlanRequestRecord(
            User user,
            PlanDefinition def,
            String billingCycle,
            String fullName,
            String email,
            String phone,
            String portfolioLinks,
            String notes,
            String initialStatus,
            boolean expireConflicting) {
        if (expireConflicting && !"SETUP_SERVICE".equals(def.code())) {
            List<PlanRequest> existing = refreshAndLoad(user.getId());
            existing.stream()
                    .filter(r -> def.category().equals(r.getCategory()) && "ACTIVE".equals(r.getStatus()))
                    .forEach(conflict -> {
                        conflict.setStatus("EXPIRED");
                        conflict.setUpdatedAt(Instant.now());
                        planRequestRepository.save(conflict);
                    });
        }

        PlanRequest req = new PlanRequest();
        req.setUserId(user.getId());
        req.setPlanCode(def.code());
        req.setPlanName(def.name());
        req.setCategory(def.category());
        req.setBillingCycle(billingCycle);
        req.setPrice(resolveDisplayPrice(def, billingCycle));
        req.setAmountPaise(resolveAmountPaise(def, billingCycle));
        req.setFullName(fullName);
        req.setEmail(email);
        req.setPhone(phone);
        req.setPortfolioLinks(portfolioLinks);
        req.setNotes(notes);
        req.setStatus(initialStatus);
        req.setPaymentStatus("FREE_PAGE".equals(def.code()) ? "FREE" : ("PENDING_PAYMENT".equals(initialStatus) ? "PENDING" : "BETA_FREE"));
        Instant now = Instant.now();
        req.setCreatedAt(now);
        req.setUpdatedAt(now);

        if ("ACTIVE".equals(initialStatus)) {
            req.setActivatedAt(now);
            if (!"FREE_PAGE".equals(def.code()) && !("SETUP_SERVICE".equals(def.code()) && "one_time".equals(billingCycle))) {
                long days = "threeMonths".equals(billingCycle) ? 90L : 30L;
                req.setExpiresAt(now.plus(days, ChronoUnit.DAYS));
            }
        }
        return planRequestRepository.save(req);
    }

    @Transactional
    public PlanRequest activatePlanAfterVerification(PlanRequest req) {
        if ("ACTIVE".equals(req.getStatus())) {
            return req;
        }
        Instant now = Instant.now();
        List<PlanRequest> existing = refreshAndLoad(req.getUserId());
        Instant baseExpiry = now;

        for (PlanRequest conflict : existing) {
            if (!conflict.getId().equals(req.getId())
                    && req.getCategory().equals(conflict.getCategory())
                    && ("ACTIVE".equals(conflict.getStatus()) || "PENDING".equals(conflict.getStatus()))) {
                if (req.getPlanCode().equals(conflict.getPlanCode())
                        && conflict.getExpiresAt() != null
                        && conflict.getExpiresAt().isAfter(baseExpiry)) {
                    baseExpiry = conflict.getExpiresAt();
                }
                conflict.setStatus("EXPIRED");
                conflict.setUpdatedAt(now);
                planRequestRepository.save(conflict);
            }
        }

        req.setStatus("ACTIVE");
        req.setPaymentStatus("PAID");
        req.setActivatedAt(now);
        if (!"FREE_PAGE".equals(req.getPlanCode()) && !("SETUP_SERVICE".equals(req.getPlanCode()) && "one_time".equals(req.getBillingCycle()))) {
            long days = "threeMonths".equals(req.getBillingCycle()) ? 90L : 30L;
            req.setExpiresAt(baseExpiry.plus(days, ChronoUnit.DAYS));
        }
        req.setUpdatedAt(now);
        return planRequestRepository.save(req);
    }

    @Transactional
    public List<PlanRequest> refreshAndLoad(Long userId) {
        List<PlanRequest> list = planRequestRepository.findByUserIdOrderByCreatedAtDesc(userId);
        Instant now = Instant.now();
        for (PlanRequest pr : list) {
            if ("ACTIVE".equals(pr.getStatus()) && pr.getExpiresAt() != null && pr.getExpiresAt().isBefore(now)) {
                pr.setStatus("EXPIRED");
                pr.setUpdatedAt(now);
                planRequestRepository.save(pr);
            }
        }
        return list;
    }

    @Transactional
    public PlanEntitlements getEntitlements(Long userId) {
        if (userId == null) {
            return buildEntitlements(List.of());
        }
        return buildEntitlements(refreshAndLoad(userId));
    }

    public PlanEntitlements buildEntitlements(List<PlanRequest> requests) {
        int galleryLimit = 5;
        boolean hasCreatorPro = false;
        boolean hasWorkspace = false;
        boolean hasSetup = false;
        String setupType = "";
        String activeCreatorCode = "FREE_PAGE";
        String activeWorkspaceCode = "";

        Instant now = Instant.now();
        for (PlanRequest pr : requests) {
            if (!"ACTIVE".equals(pr.getStatus())) {
                continue;
            }
            if (pr.getExpiresAt() != null && pr.getExpiresAt().isBefore(now)) {
                continue;
            }
            if ("CREATOR_PRO".equals(pr.getPlanCode())) {
                hasCreatorPro = true;
                activeCreatorCode = "CREATOR_PRO";
                galleryLimit = Math.max(galleryLimit, 50);
            } else if ("PRODUCTION_WORKSPACE".equals(pr.getPlanCode())) {
                hasWorkspace = true;
                activeWorkspaceCode = "PRODUCTION_WORKSPACE";
                galleryLimit = Math.max(galleryLimit, 250);
            } else if ("SETUP_SERVICE".equals(pr.getPlanCode())) {
                hasSetup = true;
                setupType = pr.getBillingCycle() != null ? pr.getBillingCycle() : "one_time";
            }
        }

        return new PlanEntitlements(
                galleryLimit,
                hasCreatorPro || hasWorkspace,
                hasCreatorPro || hasWorkspace,
                hasCreatorPro || hasWorkspace,
                hasWorkspace,
                hasWorkspace,
                hasWorkspace,
                hasWorkspace,
                hasSetup,
                setupType,
                activeCreatorCode,
                activeWorkspaceCode
        );
    }

    public Map<String, Object> buildPlansResponse(List<PlanRequest> requests) {
        PlanRequest activeCreatorPlan = null;
        PlanRequest activeWorkspacePlan = null;
        PlanRequest activeSetupPlan = null;

        for (PlanRequest pr : requests) {
            if ("ACTIVE".equals(pr.getStatus())) {
                if ("CREATOR_PLAN".equals(pr.getCategory()) && activeCreatorPlan == null) {
                    activeCreatorPlan = pr;
                } else if ("WORKSPACE_PLAN".equals(pr.getCategory()) && activeWorkspacePlan == null) {
                    activeWorkspacePlan = pr;
                } else if ("SETUP_SERVICE".equals(pr.getCategory()) && activeSetupPlan == null) {
                    activeSetupPlan = pr;
                }
            }
        }

        PlanEntitlements entitlements = buildEntitlements(requests);

        Map<String, Object> activePlans = new LinkedHashMap<>();
        activePlans.put("creatorPlan", activeCreatorPlan);
        activePlans.put("workspacePlan", activeWorkspacePlan);
        activePlans.put("setupPlan", activeSetupPlan);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("success", true);
        out.put("requests", requests);
        out.put("activePlans", activePlans);
        out.put("galleryPhotoLimit", entitlements.galleryPhotoLimit());
        out.put("entitlements", entitlements);
        return out;
    }

    @Scheduled(fixedDelayString = "${loopiaz.plans.expiry-poll-ms:3600000}", initialDelay = 60000)
    @Transactional
    public void processExpiringAndExpiredSubscriptions() {
        Instant now = Instant.now();
        List<PlanRequest> expired = planRequestRepository.findByStatusAndExpiresAtBefore("ACTIVE", now);
        for (PlanRequest pr : expired) {
            pr.setStatus("EXPIRED");
            pr.setUpdatedAt(now);
            planRequestRepository.save(pr);
        }

        Instant warningCutoff = now.plus(3, ChronoUnit.DAYS);
        List<PlanRequest> expiringSoon = planRequestRepository
                .findByStatusAndExpiresAtBetweenAndExpiryWarningSentAtIsNull("ACTIVE", now, warningCutoff);
        for (PlanRequest pr : expiringSoon) {
            if (pr.getUserId() != null) {
                userRepository.findById(Objects.requireNonNull(pr.getUserId())).ifPresent(user ->
                        emailNotificationService.enqueueSubscriptionExpiryReminder(user, pr));
            }
            pr.setExpiryWarningSentAt(now);
            pr.setUpdatedAt(now);
            planRequestRepository.save(pr);
        }
    }

    public String normalizePlanCode(String raw) {
        if (raw == null || raw.isEmpty()) return "";
        String norm = raw.trim().toUpperCase(Locale.ROOT).replace(' ', '_').replace('-', '_');
        return switch (norm) {
            case "FREE", "FREE_PAGE", "THE_FREE_PAGE" -> "FREE_PAGE";
            case "CREATOR_PRO", "PRO_TALENT", "PRO" -> "CREATOR_PRO";
            case "SETUP", "SETUP_SERVICE" -> "SETUP_SERVICE";
            case "PRODUCTION_WORKSPACE", "PRODUCTION_HOUSE", "WORKSPACE" -> "PRODUCTION_WORKSPACE";
            default -> norm;
        };
    }
}
