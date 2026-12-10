package com.loopiaz.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Backend-only Razorpay payment gateway service.
 * Keeps key_secret and webhook_secret strictly on the backend, performs constant-time
 * HMAC-SHA256 signature verification, and cross-checks payment status/amount/currency
 * directly with Razorpay REST APIs.
 */
@Service
public class RazorpayPaymentService {

    private static final String RAZORPAY_API_BASE = "https://api.razorpay.com/v1";

    private final RazorpayHttpTransport transport;
    private final Environment environment;
    private final String keyId;
    private final String keySecret;
    private final String webhookSecret;
    private final boolean allowFreeBetaConfig;

    public RazorpayPaymentService(
            RazorpayHttpTransport transport,
            Environment environment,
            @Value("${loopiaz.razorpay.key-id:}") String keyId,
            @Value("${loopiaz.razorpay.key-secret:}") String keySecret,
            @Value("${loopiaz.razorpay.webhook-secret:}") String webhookSecret,
            @Value("${loopiaz.payments.allow-free-beta:false}") boolean allowFreeBetaConfig) {
        this.transport = transport;
        this.environment = environment;
        this.keyId = trimSafe(keyId);
        this.keySecret = trimSafe(keySecret);
        this.webhookSecret = trimSafe(webhookSecret);
        this.allowFreeBetaConfig = allowFreeBetaConfig;
    }

    public boolean isRazorpayConfigured() {
        return !keyId.isEmpty() && !keySecret.isEmpty();
    }

    public boolean isWebhookConfigured() {
        return !webhookSecret.isEmpty();
    }

    public boolean isFreeBetaAllowed() {
        boolean isProd = environment != null && Arrays.asList(environment.getActiveProfiles()).contains("prod");
        return !isProd && allowFreeBetaConfig && !isRazorpayConfigured();
    }

    public String getPublicKeyId() {
        return keyId;
    }

    public CreatedOrder createOrder(long amountPaise, String currency, String receipt, Map<String, String> notes) {
        if (!isRazorpayConfigured()) {
            throw new IllegalStateException("Razorpay payment gateway is not configured on this server.");
        }
        if (amountPaise <= 0) {
            throw new IllegalArgumentException("Order amount must be positive.");
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("amount", amountPaise);
        body.put("currency", currency != null && !currency.isBlank() ? currency : "INR");
        body.put("receipt", receipt);
        body.put("payment_capture", 1);
        if (notes != null && !notes.isEmpty()) {
            body.put("notes", notes);
        }

        try {
            RazorpayHttpTransport.RazorpayApiResponse res = transport.postJson(
                    RAZORPAY_API_BASE + "/orders", keyId, keySecret, body);
            if (!res.isSuccess() || res.json() == null || !res.json().has("id")) {
                throw new PaymentGatewayException("Unable to create payment order with Razorpay.");
            }
            JsonNode json = res.json();
            return new CreatedOrder(
                    json.get("id").asText(),
                    json.has("amount") ? json.get("amount").asLong() : amountPaise,
                    json.has("currency") ? json.get("currency").asText() : "INR",
                    json.has("status") ? json.get("status").asText() : "created"
            );
        } catch (PaymentGatewayException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new PaymentGatewayException("Payment gateway communication failed while creating order.");
        }
    }

    public VerifiedPayment fetchAndValidatePayment(
            String razorpayPaymentId,
            String expectedOrderId,
            long expectedAmountPaise,
            String expectedCurrency) {
        if (!isRazorpayConfigured()) {
            throw new IllegalStateException("Razorpay payment gateway is not configured.");
        }
        try {
            RazorpayHttpTransport.RazorpayApiResponse res = transport.get(
                    RAZORPAY_API_BASE + "/payments/" + razorpayPaymentId, keyId, keySecret);
            if (!res.isSuccess() || res.json() == null) {
                throw new PaymentGatewayException("Unable to verify payment status with Razorpay.");
            }
            JsonNode json = res.json();
            String status = json.has("status") ? json.get("status").asText() : "";
            long amount = json.has("amount") ? json.get("amount").asLong() : -1L;
            String currency = json.has("currency") ? json.get("currency").asText() : "";
            String orderId = json.has("order_id") ? json.get("order_id").asText() : "";

            boolean validStatus = "captured".equalsIgnoreCase(status) || "authorized".equalsIgnoreCase(status);
            if (!validStatus) {
                throw new PaymentVerificationException("Payment is not captured or authorized (status=" + status + ").");
            }
            if (!expectedOrderId.equals(orderId)) {
                throw new PaymentVerificationException("Payment order_id mismatch.");
            }
            if (amount != expectedAmountPaise) {
                throw new PaymentVerificationException("Payment amount mismatch.");
            }
            if (!expectedCurrency.equalsIgnoreCase(currency)) {
                throw new PaymentVerificationException("Payment currency mismatch.");
            }
            return new VerifiedPayment(razorpayPaymentId, orderId, amount, currency, status);
        } catch (PaymentVerificationException | PaymentGatewayException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new PaymentGatewayException("Failed to fetch payment details from Razorpay.");
        }
    }

    public boolean verifyPaymentSignature(String orderId, String paymentId, String providedSignature) {
        if (keySecret.isEmpty() || orderId == null || paymentId == null || providedSignature == null) {
            return false;
        }
        String payload = orderId.trim() + "|" + paymentId.trim();
        String expected = hmacSha256Hex(keySecret, payload);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                providedSignature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    public boolean verifyWebhookSignature(String rawBody, String providedSignature) {
        if (webhookSecret.isEmpty() || rawBody == null || providedSignature == null || providedSignature.isBlank()) {
            return false;
        }
        String expected = hmacSha256Hex(webhookSecret, rawBody);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                providedSignature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    public static String hmacSha256Hex(String secret, String payload) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] digest = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(digest.length * 2);
            for (byte b : digest) {
                sb.append(String.format("%02x", b));
            }
            return sb.toString();
        } catch (Exception ex) {
            throw new IllegalStateException("HmacSHA256 unavailable", ex);
        }
    }

    private String trimSafe(String s) {
        return s == null ? "" : s.trim();
    }

    public record CreatedOrder(String orderId, long amountPaise, String currency, String status) {}
    public record VerifiedPayment(String paymentId, String orderId, long amountPaise, String currency, String status) {}

    public static class PaymentGatewayException extends RuntimeException {
        public PaymentGatewayException(String message) { super(message); }
    }

    public static class PaymentVerificationException extends RuntimeException {
        public PaymentVerificationException(String message) { super(message); }
    }
}
