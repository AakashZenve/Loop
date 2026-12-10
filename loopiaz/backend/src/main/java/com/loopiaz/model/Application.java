package com.loopiaz.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "applications")
public class Application {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private Long castingCallId;
    @Column(name = "applicant_user_id")
    private Long applicantUserId;
    private String applicantName;
    private String email;
    private String phone;
    private String portfolioUrl;
    private String roleAppliedFor;
    
    @Column(length = 2000)
    private String message;

    @Column(length = 40)
    private String status = "APPLIED";

    private LocalDateTime appliedAt = LocalDateTime.now();

    public Application() {}

    public Application(Long castingCallId, String applicantName, String email, String phone, String portfolioUrl, String roleAppliedFor, String message) {
        this.castingCallId = castingCallId;
        this.applicantName = applicantName;
        this.email = email;
        this.phone = phone;
        this.portfolioUrl = portfolioUrl;
        this.roleAppliedFor = roleAppliedFor;
        this.message = message;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getCastingCallId() { return castingCallId; }
    public void setCastingCallId(Long castingCallId) { this.castingCallId = castingCallId; }

    public Long getApplicantUserId() { return applicantUserId; }
    public void setApplicantUserId(Long applicantUserId) { this.applicantUserId = applicantUserId; }

    public String getApplicantName() { return applicantName; }
    public void setApplicantName(String applicantName) { this.applicantName = applicantName; }

    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }

    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }

    public String getPortfolioUrl() { return portfolioUrl; }
    public void setPortfolioUrl(String portfolioUrl) { this.portfolioUrl = portfolioUrl; }

    public String getRoleAppliedFor() { return roleAppliedFor; }
    public void setRoleAppliedFor(String roleAppliedFor) { this.roleAppliedFor = roleAppliedFor; }

    public String getMessage() { return message; }
    public void setMessage(String message) { this.message = message; }

    public String getStatus() { return status != null && !status.isBlank() ? status : "APPLIED"; }
    public void setStatus(String status) { this.status = status; }

    public LocalDateTime getAppliedAt() { return appliedAt; }
    public void setAppliedAt(LocalDateTime appliedAt) { this.appliedAt = appliedAt; }
}
