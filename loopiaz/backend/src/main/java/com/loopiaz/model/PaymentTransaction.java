package com.loopiaz.model;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Auditable payment transaction ledger. Never stores card numbers, CVV, or PINs.
 */
@Entity
@Table(name = "payment_transactions", indexes = {
        @Index(name = "idx_pay_tx_user", columnList = "user_id"),
        @Index(name = "idx_pay_tx_order_id", columnList = "razorpay_order_id", unique = true),
        @Index(name = "idx_pay_tx_payment_id", columnList = "razorpay_payment_id", unique = true),
        @Index(name = "idx_pay_tx_idempotency", columnList = "idempotency_key", unique = true)
})
public class PaymentTransaction {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(name = "plan_request_id")
    private Long planRequestId;

    @Column(name = "plan_code", nullable = false, length = 64)
    private String planCode;

    @Column(name = "billing_cycle", nullable = false, length = 32)
    private String billingCycle;

    @Column(name = "amount_paise", nullable = false)
    private long amountPaise;

    @Column(name = "currency", nullable = false, length = 8)
    private String currency = "INR";

    @Column(name = "idempotency_key", length = 128, unique = true)
    private String idempotencyKey;

    @Column(name = "razorpay_order_id", length = 100, unique = true)
    private String razorpayOrderId;

    @Column(name = "razorpay_payment_id", length = 100, unique = true)
    private String razorpayPaymentId;

    @Column(name = "status", nullable = false, length = 32)
    private String status = "CREATED";

    @Column(name = "provider_verified", nullable = false)
    private boolean providerVerified = false;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "client_ip", length = 64)
    private String clientIp;

    @Column(name = "failure_reason", length = 500)
    private String failureReason;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public Long getPlanRequestId() { return planRequestId; }
    public void setPlanRequestId(Long planRequestId) { this.planRequestId = planRequestId; }

    public String getPlanCode() { return planCode; }
    public void setPlanCode(String planCode) { this.planCode = planCode; }

    public String getBillingCycle() { return billingCycle; }
    public void setBillingCycle(String billingCycle) { this.billingCycle = billingCycle; }

    public long getAmountPaise() { return amountPaise; }
    public void setAmountPaise(long amountPaise) { this.amountPaise = amountPaise; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }

    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }

    public String getRazorpayOrderId() { return razorpayOrderId; }
    public void setRazorpayOrderId(String razorpayOrderId) { this.razorpayOrderId = razorpayOrderId; }

    public String getRazorpayPaymentId() { return razorpayPaymentId; }
    public void setRazorpayPaymentId(String razorpayPaymentId) { this.razorpayPaymentId = razorpayPaymentId; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public boolean isProviderVerified() { return providerVerified; }
    public void setProviderVerified(boolean providerVerified) { this.providerVerified = providerVerified; }

    public Instant getVerifiedAt() { return verifiedAt; }
    public void setVerifiedAt(Instant verifiedAt) { this.verifiedAt = verifiedAt; }

    public String getClientIp() { return clientIp; }
    public void setClientIp(String clientIp) { this.clientIp = clientIp; }

    public String getFailureReason() { return failureReason; }
    public void setFailureReason(String failureReason) { this.failureReason = failureReason; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
