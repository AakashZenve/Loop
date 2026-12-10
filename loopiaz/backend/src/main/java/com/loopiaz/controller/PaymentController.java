package com.loopiaz.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.config.RequestIpResolver;
import com.loopiaz.model.PaymentTransaction;
import com.loopiaz.model.PaymentWebhookEvent;
import com.loopiaz.model.PlanRequest;
import com.loopiaz.model.User;
import com.loopiaz.repository.PaymentTransactionRepository;
import com.loopiaz.repository.PaymentWebhookEventRepository;
import com.loopiaz.repository.PlanRequestRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.PlanService;
import com.loopiaz.service.RazorpayPaymentService;
import com.loopiaz.service.SecurityMonitorService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/payments")
@SuppressWarnings("null")
public class PaymentController {

    private final AuthService authService;
    private final PlanService planService;
    private final PlanRequestRepository planRequestRepository;
    private final PaymentTransactionRepository paymentTransactionRepository;
    private final PaymentWebhookEventRepository paymentWebhookEventRepository;
    private final RazorpayPaymentService razorpayPaymentService;
    private final SecurityMonitorService securityMonitorService;
    private final RequestIpResolver requestIpResolver;
    private final ObjectMapper objectMapper;

    public PaymentController(
            AuthService authService,
            PlanService planService,
            PlanRequestRepository planRequestRepository,
            PaymentTransactionRepository paymentTransactionRepository,
            PaymentWebhookEventRepository paymentWebhookEventRepository,
            RazorpayPaymentService razorpayPaymentService,
            SecurityMonitorService securityMonitorService,
            RequestIpResolver requestIpResolver,
            ObjectMapper objectMapper) {
        this.authService = authService;
        this.planService = planService;
        this.planRequestRepository = planRequestRepository;
        this.paymentTransactionRepository = paymentTransactionRepository;
        this.paymentWebhookEventRepository = paymentWebhookEventRepository;
        this.razorpayPaymentService = razorpayPaymentService;
        this.securityMonitorService = securityMonitorService;
        this.requestIpResolver = requestIpResolver;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/config")
    public ResponseEntity<?> getPaymentConfig() {
        Map<String, Object> config = new LinkedHashMap<>();
        config.put("success", true);
        config.put("razorpayEnabled", razorpayPaymentService.isRazorpayConfigured());
        config.put("razorpayKeyId", razorpayPaymentService.isRazorpayConfigured() ? razorpayPaymentService.getPublicKeyId() : "");
        config.put("freeBetaAllowed", razorpayPaymentService.isFreeBetaAllowed());
        config.put("currency", "INR");
        return ResponseEntity.ok(config);
    }

    @GetMapping("/history")
    public ResponseEntity<?> getMyPaymentHistory(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        List<Map<String, Object>> history = paymentTransactionRepository.findByUserIdOrderByCreatedAtDesc(user.getId())
                .stream()
                .map(tx -> {
                    Map<String, Object> m = new LinkedHashMap<>();
                    m.put("id", tx.getId());
                    m.put("planCode", tx.getPlanCode());
                    m.put("billingCycle", tx.getBillingCycle());
                    m.put("amountPaise", tx.getAmountPaise());
                    m.put("currency", tx.getCurrency());
                    m.put("razorpayOrderId", tx.getRazorpayOrderId());
                    m.put("razorpayPaymentId", tx.getRazorpayPaymentId());
                    m.put("status", tx.getStatus());
                    m.put("providerVerified", tx.isProviderVerified());
                    m.put("verifiedAt", tx.getVerifiedAt() != null ? tx.getVerifiedAt().toString() : null);
                    m.put("createdAt", tx.getCreatedAt() != null ? tx.getCreatedAt().toString() : null);
                    return m;
                })
                .toList();
        return ResponseEntity.ok(Map.of("success", true, "transactions", history));
    }

    @PostMapping("/razorpay/order")
    @Transactional
    public ResponseEntity<?> createRazorpayOrder(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKeyHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        if (!razorpayPaymentService.isRazorpayConfigured()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("success", false, "error", "Razorpay payment gateway is not configured."));
        }

        String idempotencyKey = (idempotencyKeyHeader != null && !idempotencyKeyHeader.isBlank())
                ? user.getId() + ":" + idempotencyKeyHeader.trim()
                : null;
        if (idempotencyKey != null) {
            Optional<PaymentTransaction> existingTx = paymentTransactionRepository.findByIdempotencyKey(idempotencyKey);
            if (existingTx.isPresent()) {
                PaymentTransaction tx = existingTx.get();
                return ResponseEntity.ok(Map.of(
                        "success", true,
                        "idempotent", true,
                        "orderId", tx.getRazorpayOrderId(),
                        "amountPaise", tx.getAmountPaise(),
                        "currency", tx.getCurrency(),
                        "keyId", razorpayPaymentService.getPublicKeyId(),
                        "planRequestId", tx.getPlanRequestId()
                ));
            }
        }

        String rawCode = str(payload.get("planCode") != null ? payload.get("planCode") : payload.get("plan"));
        PlanService.PlanDefinition def = planService.getPlanDefinition(rawCode);
        if (def == null) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Unknown plan selected."));
        }
        String billingCycle = planService.resolveBillingCycle(def, str(payload.get("billingCycle")));
        long amountPaise = planService.resolveAmountPaise(def, billingCycle);
        if (amountPaise <= 0) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Free plans do not require payment."));
        }

        boolean allowSwitch = Boolean.parseBoolean(String.valueOf(payload.getOrDefault("replaceExisting", "false")));
        boolean renew = Boolean.parseBoolean(String.valueOf(payload.getOrDefault("renew", "false")));
        Optional<String> conflict = planService.checkConflict(user.getId(), def, allowSwitch, renew);
        if (conflict.isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("success", false, "error", conflict.get()));
        }

        String fullName = fallback(str(payload.get("fullName")), user.getName());
        String email = fallback(str(payload.get("email")), user.getEmail());
        String phone = fallback(str(payload.get("phone")), user.getPhone() != null ? user.getPhone() : "");
        String portfolioLinks = str(payload.get("portfolioLinks"));
        String notes = str(payload.get("notes"));

        PlanRequest pendingPlan = planService.createPlanRequestRecord(
                user, def, billingCycle, fullName, email, phone, portfolioLinks, notes,
                "PENDING_PAYMENT", false);

        String receipt = "lpz_" + user.getId() + "_" + pendingPlan.getId();
        RazorpayPaymentService.CreatedOrder order = razorpayPaymentService.createOrder(
                amountPaise,
                "INR",
                receipt,
                Map.of("planCode", def.code(), "billingCycle", billingCycle, "userId", String.valueOf(user.getId()))
        );

        PaymentTransaction tx = new PaymentTransaction();
        tx.setUserId(user.getId());
        tx.setPlanRequestId(pendingPlan.getId());
        tx.setPlanCode(def.code());
        tx.setBillingCycle(billingCycle);
        tx.setAmountPaise(order.amountPaise());
        tx.setCurrency(order.currency());
        tx.setIdempotencyKey(idempotencyKey);
        tx.setRazorpayOrderId(order.orderId());
        tx.setStatus("CREATED");
        tx.setClientIp(requestIpResolver.resolveClientIp(request));
        tx.setCreatedAt(Instant.now());
        tx.setUpdatedAt(Instant.now());
        paymentTransactionRepository.save(tx);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "orderId", order.orderId(),
                "amountPaise", order.amountPaise(),
                "currency", order.currency(),
                "keyId", razorpayPaymentService.getPublicKeyId(),
                "planRequestId", pendingPlan.getId()
        ));
    }

    @PostMapping("/razorpay/verify")
    @Transactional
    public ResponseEntity<?> verifyRazorpayPayment(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        String clientIp = requestIpResolver.resolveClientIp(request);

        String orderId = str(payload.get("razorpay_order_id") != null ? payload.get("razorpay_order_id") : payload.get("orderId"));
        String paymentId = str(payload.get("razorpay_payment_id") != null ? payload.get("razorpay_payment_id") : payload.get("paymentId"));
        String signature = str(payload.get("razorpay_signature") != null ? payload.get("razorpay_signature") : payload.get("signature"));

        if (orderId.isEmpty() || paymentId.isEmpty() || signature.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Missing Razorpay payment verification fields."));
        }

        Optional<PaymentTransaction> txOpt = paymentTransactionRepository.findByRazorpayOrderId(orderId);
        if (txOpt.isEmpty()) {
            securityMonitorService.recordEvent("PAYMENT_SIGNATURE_INVALID", "WARN", user.getId(), clientIp, orderId, "Unknown Razorpay order ID");
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("success", false, "error", "Payment order not found."));
        }

        PaymentTransaction tx = txOpt.get();
        if (!tx.getUserId().equals(user.getId())) {
            securityMonitorService.recordEvent("IDOR_ATTEMPT", "CRITICAL", user.getId(), clientIp, orderId, "Attempted payment verification for another user's order");
            return authService.forbidden("You are not authorized to verify this payment order.");
        }

        // Idempotency & replay checks
        if ("PAID".equals(tx.getStatus())) {
            if (paymentId.equals(tx.getRazorpayPaymentId())) {
                List<PlanRequest> updatedList = planService.refreshAndLoad(user.getId());
                Map<String, Object> body = new LinkedHashMap<>(planService.buildPlansResponse(updatedList));
                body.put("idempotent", true);
                body.put("message", "Payment already verified.");
                return ResponseEntity.ok(body);
            }
            securityMonitorService.recordEvent("PAYMENT_REPLAY_DETECTED", "CRITICAL", user.getId(), clientIp, orderId, "Different paymentId replayed on paid order");
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("success", false, "error", "Order already settled with another payment."));
        }

        Optional<PaymentTransaction> existingPayment = paymentTransactionRepository.findByRazorpayPaymentId(paymentId);
        if (existingPayment.isPresent() && !existingPayment.get().getId().equals(tx.getId())) {
            securityMonitorService.recordEvent("PAYMENT_REPLAY_DETECTED", "CRITICAL", user.getId(), clientIp, paymentId, "Reused paymentId across orders");
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("success", false, "error", "Duplicate payment reference detected."));
        }

        if (!razorpayPaymentService.verifyPaymentSignature(orderId, paymentId, signature)) {
            tx.setStatus("FAILED");
            tx.setFailureReason("Invalid HMAC signature");
            tx.setUpdatedAt(Instant.now());
            paymentTransactionRepository.save(tx);
            markLinkedPlanFailed(tx.getPlanRequestId());
            securityMonitorService.recordEvent("PAYMENT_SIGNATURE_INVALID", "CRITICAL", user.getId(), clientIp, orderId, "Invalid Razorpay payment signature");
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("success", false, "error", "Payment signature verification failed."));
        }

        try {
            razorpayPaymentService.fetchAndValidatePayment(paymentId, orderId, tx.getAmountPaise(), tx.getCurrency());
        } catch (RazorpayPaymentService.PaymentVerificationException ex) {
            tx.setStatus("FAILED");
            tx.setFailureReason(ex.getMessage());
            tx.setUpdatedAt(Instant.now());
            paymentTransactionRepository.save(tx);
            markLinkedPlanFailed(tx.getPlanRequestId());
            securityMonitorService.recordEvent("PAYMENT_AMOUNT_MISMATCH", "CRITICAL", user.getId(), clientIp, orderId, ex.getMessage());
            return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of("success", false, "error", "Payment validation with gateway failed."));
        } catch (RazorpayPaymentService.PaymentGatewayException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY).body(Map.of("success", false, "error", ex.getMessage()));
        }

        tx.setRazorpayPaymentId(paymentId);
        tx.setStatus("PAID");
        tx.setProviderVerified(true);
        tx.setVerifiedAt(Instant.now());
        tx.setUpdatedAt(Instant.now());
        paymentTransactionRepository.save(tx);

        PlanRequest activated = null;
        if (tx.getPlanRequestId() != null) {
            activated = planRequestRepository.findById(tx.getPlanRequestId())
                    .map(planService::activatePlanAfterVerification)
                    .orElse(null);
        }

        securityMonitorService.recordEvent("PAYMENT_VERIFIED", "INFO", user.getId(), clientIp, orderId, "Verified payment " + paymentId);
        List<PlanRequest> updatedList = planService.refreshAndLoad(user.getId());
        Map<String, Object> body = new LinkedHashMap<>(planService.buildPlansResponse(updatedList));
        body.put("request", activated);
        body.put("message", "Payment verified and plan activated.");
        return ResponseEntity.ok(body);
    }

    @PostMapping("/razorpay/webhook")
    @Transactional
    public ResponseEntity<?> handleRazorpayWebhook(
            @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature,
            @RequestHeader(value = "X-Razorpay-Event-Id", required = false) String eventIdHeader,
            @RequestBody String rawBody,
            HttpServletRequest request) {
        String clientIp = requestIpResolver.resolveClientIp(request);

        if (!razorpayPaymentService.isWebhookConfigured()) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("success", false, "error", "Webhook secret not configured."));
        }
        if (!razorpayPaymentService.verifyWebhookSignature(rawBody, signature)) {
            securityMonitorService.recordEvent("PAYMENT_WEBHOOK_INVALID", "CRITICAL", null, clientIp, "razorpay/webhook", "Invalid Razorpay webhook signature");
            return ResponseEntity.status(HttpStatus.UNAUTHORIZED)
                    .body(Map.of("success", false, "error", "Invalid webhook signature."));
        }

        String eventId = (eventIdHeader != null && !eventIdHeader.isBlank())
                ? eventIdHeader.trim()
                : sha256Hex(rawBody);
        if (paymentWebhookEventRepository.findByEventId(eventId).isPresent()) {
            return ResponseEntity.ok(Map.of("success", true, "duplicate", true));
        }

        JsonNode root;
        try {
            root = objectMapper.readTree(rawBody);
        } catch (Exception ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Malformed webhook payload."));
        }

        String eventType = root.has("event") ? root.get("event").asText() : "unknown";
        JsonNode paymentEntity = root.path("payload").path("payment").path("entity");
        String orderId = paymentEntity.has("order_id") ? paymentEntity.get("order_id").asText("") : "";
        String paymentId = paymentEntity.has("id") ? paymentEntity.get("id").asText("") : "";
        long amount = paymentEntity.has("amount") ? paymentEntity.get("amount").asLong(-1L) : -1L;
        String currency = paymentEntity.has("currency") ? paymentEntity.get("currency").asText("") : "";

        if ("payment.captured".equals(eventType) || "order.paid".equals(eventType)) {
            Optional<PaymentTransaction> txOpt = paymentTransactionRepository.findByRazorpayOrderId(orderId);
            if (txOpt.isPresent()) {
                PaymentTransaction tx = txOpt.get();
                if (amount != tx.getAmountPaise() || !tx.getCurrency().equalsIgnoreCase(currency)) {
                    securityMonitorService.recordEvent("PAYMENT_AMOUNT_MISMATCH", "CRITICAL", tx.getUserId(), clientIp, orderId,
                            "Webhook amount/currency mismatch");
                    return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                            .body(Map.of("success", false, "error", "Webhook amount or currency mismatch."));
                }
                if (!"PAID".equals(tx.getStatus())) {
                    tx.setRazorpayPaymentId(paymentId);
                    tx.setStatus("PAID");
                    tx.setProviderVerified(true);
                    tx.setVerifiedAt(Instant.now());
                    tx.setUpdatedAt(Instant.now());
                    paymentTransactionRepository.save(tx);
                    if (tx.getPlanRequestId() != null) {
                        planRequestRepository.findById(tx.getPlanRequestId())
                                .ifPresent(planService::activatePlanAfterVerification);
                    }
                }
            }
        } else if ("payment.failed".equals(eventType)) {
            paymentTransactionRepository.findByRazorpayOrderId(orderId).ifPresent(tx -> {
                if (!"PAID".equals(tx.getStatus())) {
                    tx.setStatus("FAILED");
                    tx.setFailureReason("Webhook reported payment failure");
                    tx.setUpdatedAt(Instant.now());
                    paymentTransactionRepository.save(tx);
                    markLinkedPlanFailed(tx.getPlanRequestId());
                }
            });
        }

        PaymentWebhookEvent recorded = new PaymentWebhookEvent();
        recorded.setEventId(eventId);
        recorded.setEventType(eventType);
        recorded.setRazorpayOrderId(orderId);
        recorded.setRazorpayPaymentId(paymentId);
        recorded.setStatus("PROCESSED");
        recorded.setProcessedAt(Instant.now());
        paymentWebhookEventRepository.save(recorded);

        return ResponseEntity.ok(Map.of("success", true, "processed", true));
    }

    private void markLinkedPlanFailed(Long planRequestId) {
        if (planRequestId == null) return;
        planRequestRepository.findById(planRequestId).ifPresent(pr -> {
            if ("PENDING_PAYMENT".equals(pr.getStatus())) {
                pr.setStatus("PAYMENT_FAILED");
                pr.setPaymentStatus("FAILED");
                pr.setUpdatedAt(Instant.now());
                planRequestRepository.save(pr);
            }
        });
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] d = md.digest((input != null ? input : "").getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(d.length * 2);
            for (byte b : d) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("SHA-256 unavailable", ex);
        }
    }

    private String str(Object o) {
        return o == null ? "" : o.toString().trim();
    }

    private String fallback(String val, String def) {
        return val.isEmpty() ? def : val;
    }
}
