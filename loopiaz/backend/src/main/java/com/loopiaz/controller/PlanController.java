package com.loopiaz.controller;

import com.loopiaz.model.PaymentTransaction;
import com.loopiaz.model.PlanRequest;
import com.loopiaz.model.User;
import com.loopiaz.repository.PaymentTransactionRepository;
import com.loopiaz.repository.PlanRequestRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.PlanService;
import com.loopiaz.service.RazorpayPaymentService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/plans")
@SuppressWarnings("null")
public class PlanController {

    private final PlanRequestRepository planRequestRepository;
    private final PaymentTransactionRepository paymentTransactionRepository;
    private final AuthService authService;
    private final PlanService planService;
    private final RazorpayPaymentService razorpayPaymentService;

    public PlanController(
            PlanRequestRepository planRequestRepository,
            PaymentTransactionRepository paymentTransactionRepository,
            AuthService authService,
            PlanService planService,
            RazorpayPaymentService razorpayPaymentService) {
        this.planRequestRepository = planRequestRepository;
        this.paymentTransactionRepository = paymentTransactionRepository;
        this.authService = authService;
        this.planService = planService;
        this.razorpayPaymentService = razorpayPaymentService;
    }

    @GetMapping
    @Transactional
    public ResponseEntity<?> getMyPlans(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        List<PlanRequest> requests = planService.refreshAndLoad(user.getId());
        return ResponseEntity.ok(planService.buildPlansResponse(requests));
    }

    @PostMapping("/request")
    @Transactional
    public ResponseEntity<?> createPlanRequest(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        String rawCode = str(payload.get("planCode") != null ? payload.get("planCode") : payload.get("plan"));
        PlanService.PlanDefinition def = planService.getPlanDefinition(rawCode);
        if (def == null) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Unknown plan selected."));
        }

        String billingCycle = planService.resolveBillingCycle(def, str(payload.get("billingCycle")));
        long amountPaise = planService.resolveAmountPaise(def, billingCycle);
        boolean allowSwitch = Boolean.parseBoolean(String.valueOf(payload.getOrDefault("replaceExisting", "false")));
        boolean renew = Boolean.parseBoolean(String.valueOf(payload.getOrDefault("renew", "false")));

        Optional<String> conflict = planService.checkConflict(user.getId(), def, allowSwitch, renew);
        if (conflict.isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("success", false, "error", conflict.get()));
        }

        // Paid plans require verified Razorpay checkout unless explicit non-prod beta mode is active
        if (amountPaise > 0 && !razorpayPaymentService.isFreeBetaAllowed()) {
            return ResponseEntity.status(HttpStatus.PAYMENT_REQUIRED).body(Map.of(
                    "success", false,
                    "paymentRequired", true,
                    "error", "Payment verification via Razorpay is required to activate " + def.name() + "."
            ));
        }

        String fullName = fallback(str(payload.get("fullName")), user.getName());
        String email = fallback(str(payload.get("email")), user.getEmail());
        String phone = fallback(str(payload.get("phone")), user.getPhone() != null ? user.getPhone() : "");
        String portfolioLinks = str(payload.get("portfolioLinks"));
        String notes = str(payload.get("notes"));

        String initialStatus = "ACTIVE";
        PlanRequest req = planService.createPlanRequestRecord(
                user, def, billingCycle, fullName, email, phone, portfolioLinks, notes, initialStatus, true);

        if (amountPaise > 0) {
            PaymentTransaction betaTx = new PaymentTransaction();
            betaTx.setUserId(user.getId());
            betaTx.setPlanRequestId(req.getId());
            betaTx.setPlanCode(def.code());
            betaTx.setBillingCycle(billingCycle);
            betaTx.setAmountPaise(0L);
            betaTx.setCurrency("INR");
            betaTx.setStatus("BETA_FREE");
            betaTx.setProviderVerified(false);
            betaTx.setVerifiedAt(Instant.now());
            paymentTransactionRepository.save(betaTx);
        }

        List<PlanRequest> updatedList = planService.refreshAndLoad(user.getId());
        Map<String, Object> body = new LinkedHashMap<>(planService.buildPlansResponse(updatedList));
        body.put("request", req);
        body.put("message", def.name() + " activated successfully.");
        return ResponseEntity.status(HttpStatus.CREATED).body(body);
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> updatePlanRequest(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<PlanRequest> opt = planRequestRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Plan request not found."));
        }

        PlanRequest req = opt.get();
        if (!req.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot modify another user's plan request.");
        }
        if ("CANCELLED".equals(req.getStatus()) || "REJECTED".equals(req.getStatus()) || "EXPIRED".equals(req.getStatus())) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "error", "Closed or expired plan requests cannot be edited."));
        }

        // Prevent extending active paid subscription expiry or price without a verified payment
        if (payload.containsKey("billingCycle") && !"FREE_PAGE".equals(req.getPlanCode())) {
            if ("ACTIVE".equals(req.getStatus())) {
                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
                        "success", false,
                        "error", "Billing cycle changes on active paid plans require a new checkout order."
                ));
            }
            PlanService.PlanDefinition def = planService.getPlanDefinition(req.getPlanCode());
            if (def != null) {
                String billingCycle = planService.resolveBillingCycle(def, str(payload.get("billingCycle")));
                req.setBillingCycle(billingCycle);
                req.setPrice(planService.resolveDisplayPrice(def, billingCycle));
            }
        }
        if (payload.containsKey("phone")) req.setPhone(str(payload.get("phone")));
        if (payload.containsKey("portfolioLinks")) req.setPortfolioLinks(str(payload.get("portfolioLinks")));
        if (payload.containsKey("notes")) req.setNotes(str(payload.get("notes")));

        req.setUpdatedAt(Instant.now());
        req = planRequestRepository.save(req);

        List<PlanRequest> updatedList = planService.refreshAndLoad(user.getId());
        Map<String, Object> body = new LinkedHashMap<>(planService.buildPlansResponse(updatedList));
        body.put("request", req);
        body.put("message", "Plan request updated.");
        return ResponseEntity.ok(body);
    }

    @PostMapping("/{id}/cancel")
    @Transactional
    public ResponseEntity<?> cancelPlanRequest(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<PlanRequest> opt = planRequestRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Plan request not found."));
        }

        PlanRequest req = opt.get();
        if (!req.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot cancel another user's plan request.");
        }

        if ("CANCELLED".equals(req.getStatus()) || "EXPIRED".equals(req.getStatus())) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "error", "This plan request is already " + req.getStatus().toLowerCase(Locale.ROOT) + "."));
        }

        req.setStatus("CANCELLED");
        req.setUpdatedAt(Instant.now());
        planRequestRepository.save(req);

        List<PlanRequest> updatedList = planService.refreshAndLoad(user.getId());
        Map<String, Object> body = new LinkedHashMap<>(planService.buildPlansResponse(updatedList));
        body.put("message", req.getPlanName() + " cancelled.");
        return ResponseEntity.ok(body);
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deletePlanRequest(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<PlanRequest> opt = planRequestRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Plan request not found."));
        }

        PlanRequest req = opt.get();
        if (!req.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot delete another user's plan request.");
        }

        planRequestRepository.delete(req);
        List<PlanRequest> updatedList = planService.refreshAndLoad(user.getId());
        Map<String, Object> body = new LinkedHashMap<>(planService.buildPlansResponse(updatedList));
        body.put("message", "Plan request removed from history.");
        return ResponseEntity.ok(body);
    }

    private String str(Object o) {
        return o == null ? "" : o.toString().trim();
    }

    private String fallback(String val, String def) {
        return val.isEmpty() ? def : val;
    }
}
