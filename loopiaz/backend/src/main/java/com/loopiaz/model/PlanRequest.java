package com.loopiaz.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "plan_requests")
public class PlanRequest {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    // FREE_PAGE, CREATOR_PRO, SETUP_SERVICE, PRODUCTION_WORKSPACE
    @Column(nullable = false)
    private String planCode;

    @Column(nullable = false)
    private String planName;

    // CREATOR_PLAN, SETUP_SERVICE, WORKSPACE_PLAN
    @Column(nullable = false)
    private String category;

    // monthly, threeMonths, one_time
    private String billingCycle;
    private String price;

    private String fullName;
    private String email;
    private String phone;

    @Column(length = 1000)
    private String portfolioLinks;

    @Column(length = 1000)
    private String notes;

    // PENDING, APPROVED, REJECTED, EXPIRED, ACTIVE, CANCELLED
    @Column(nullable = false)
    private String status = "PENDING";

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();
    private Instant activatedAt;
    private Instant expiresAt;
    private Long amountPaise;
    private String paymentStatus;
    private Instant expiryWarningSentAt;

    public PlanRequest() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getPlanCode() { return planCode; }
    public void setPlanCode(String planCode) { this.planCode = planCode; }

    public String getPlanName() { return planName; }
    public void setPlanName(String planName) { this.planName = planName; }

    public String getCategory() { return category; }
    public void setCategory(String category) { this.category = category; }

    public String getBillingCycle() { return billingCycle; }
    public void setBillingCycle(String billingCycle) { this.billingCycle = billingCycle; }

    public String getPrice() { return price; }
    public void setPrice(String price) { this.price = price; }

    public String getFullName() { return fullName; }
    public void setFullName(String fullName) { this.fullName = fullName; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }

    public String getPortfolioLinks() { return portfolioLinks; }
    public void setPortfolioLinks(String portfolioLinks) { this.portfolioLinks = portfolioLinks; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }

    public Instant getExpiresAt() { return expiresAt; }
    public void setExpiresAt(Instant expiresAt) { this.expiresAt = expiresAt; }

    public Instant getActivatedAt() { return activatedAt; }
    public void setActivatedAt(Instant activatedAt) { this.activatedAt = activatedAt; }

    public Long getAmountPaise() { return amountPaise; }
    public void setAmountPaise(Long amountPaise) { this.amountPaise = amountPaise; }

    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }

    public Instant getExpiryWarningSentAt() { return expiryWarningSentAt; }
    public void setExpiryWarningSentAt(Instant expiryWarningSentAt) { this.expiryWarningSentAt = expiryWarningSentAt; }
}
