package com.loopiaz.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "users", indexes = {
        @Index(name = "idx_users_email", columnList = "email", unique = true),
        @Index(name = "idx_users_token", columnList = "token")
})
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(nullable = false, unique = true)
    private String email;

    @JsonIgnore
    @Column(nullable = false)
    private String password;

    private String phone;

    @Column(length = 2000)
    private String bio;

    private String location;
    private String languages;
    private String role;
    private String department;
    private String avatarUrl;

    @JsonIgnore
    private String token;

    @JsonIgnore
    private Instant tokenExpiresAt;

    @Column(name = "welcome_email_sent", columnDefinition = "boolean default false not null")
    private boolean welcomeEmailSent = false;

    @Column(name = "welcome_email_sent_at")
    private Instant welcomeEmailSentAt;

    @Column(name = "is_admin", columnDefinition = "boolean default false not null")
    private boolean admin = false;

    @Column(name = "role_type", length = 32)
    private String roleType = "USER";

    @Column(name = "failed_login_attempts", columnDefinition = "integer default 0 not null")
    private int failedLoginAttempts = 0;

    @Column(name = "locked_until")
    private Instant lockedUntil;

    @Column(name = "token_version", columnDefinition = "bigint default 0 not null")
    private long tokenVersion = 0L;

    @Column(name = "mfa_enabled", columnDefinition = "boolean default false not null")
    private boolean mfaEnabled = false;

    @JsonIgnore
    @Column(name = "mfa_secret", length = 128)
    private String mfaSecret;

    @Column(name = "password_changed_at")
    private Instant passwordChangedAt;

    @Column(name = "account_status", columnDefinition = "varchar(32) default 'ACTIVE' not null", length = 32)
    private String accountStatus = "ACTIVE";

    public User() {}

    public User(String name, String email, String password, String role, String department, String avatarUrl) {
        this.name = name;
        this.email = email;
        this.password = password;
        this.role = role != null ? role : "Creator";
        this.department = department != null ? department : "Direction";
        this.avatarUrl = avatarUrl != null ? avatarUrl : "";
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }

    public String getPhone() {
        return phone;
    }

    public void setPhone(String phone) {
        this.phone = phone;
    }

    public String getBio() {
        return bio;
    }

    public void setBio(String bio) {
        this.bio = bio;
    }

    public String getLocation() {
        return location;
    }

    public void setLocation(String location) {
        this.location = location;
    }

    public String getLanguages() {
        return languages;
    }

    public void setLanguages(String languages) {
        this.languages = languages;
    }

    public String getRole() {
        return role;
    }

    public void setRole(String role) {
        this.role = role;
    }

    public String getDepartment() {
        return department;
    }

    public void setDepartment(String department) {
        this.department = department;
    }

    public String getAvatarUrl() {
        return avatarUrl;
    }

    public void setAvatarUrl(String avatarUrl) {
        this.avatarUrl = avatarUrl;
    }

    public String getToken() {
        return token;
    }

    public void setToken(String token) {
        this.token = token;
    }

    public Instant getTokenExpiresAt() {
        return tokenExpiresAt;
    }

    public void setTokenExpiresAt(Instant tokenExpiresAt) {
        this.tokenExpiresAt = tokenExpiresAt;
    }

    public boolean isWelcomeEmailSent() {
        return welcomeEmailSent;
    }

    public void setWelcomeEmailSent(boolean welcomeEmailSent) {
        this.welcomeEmailSent = welcomeEmailSent;
    }

    public Instant getWelcomeEmailSentAt() {
        return welcomeEmailSentAt;
    }

    public void setWelcomeEmailSentAt(Instant welcomeEmailSentAt) {
        this.welcomeEmailSentAt = welcomeEmailSentAt;
    }

    public boolean isAdmin() {
        return admin || "ADMIN".equalsIgnoreCase(roleType) || "SUPER_ADMIN".equalsIgnoreCase(roleType);
    }

    public void setAdmin(boolean admin) {
        this.admin = admin;
        if (admin && (this.roleType == null || "USER".equalsIgnoreCase(this.roleType))) {
            this.roleType = "ADMIN";
        } else if (!admin && "ADMIN".equalsIgnoreCase(this.roleType)) {
            this.roleType = "USER";
        }
    }

    public String getRoleType() {
        return roleType != null ? roleType : (admin ? "ADMIN" : "USER");
    }

    public void setRoleType(String roleType) {
        this.roleType = roleType;
        if ("ADMIN".equalsIgnoreCase(roleType) || "SUPER_ADMIN".equalsIgnoreCase(roleType)) {
            this.admin = true;
        }
    }

    public int getFailedLoginAttempts() {
        return failedLoginAttempts;
    }

    public void setFailedLoginAttempts(int failedLoginAttempts) {
        this.failedLoginAttempts = failedLoginAttempts;
    }

    public Instant getLockedUntil() {
        return lockedUntil;
    }

    public void setLockedUntil(Instant lockedUntil) {
        this.lockedUntil = lockedUntil;
    }

    public long getTokenVersion() {
        return tokenVersion;
    }

    public void setTokenVersion(long tokenVersion) {
        this.tokenVersion = tokenVersion;
    }

    public boolean isMfaEnabled() {
        return mfaEnabled;
    }

    public void setMfaEnabled(boolean mfaEnabled) {
        this.mfaEnabled = mfaEnabled;
    }

    public String getMfaSecret() {
        return mfaSecret;
    }

    public void setMfaSecret(String mfaSecret) {
        this.mfaSecret = mfaSecret;
    }

    public Instant getPasswordChangedAt() {
        return passwordChangedAt;
    }

    public void setPasswordChangedAt(Instant passwordChangedAt) {
        this.passwordChangedAt = passwordChangedAt;
    }

    public String getAccountStatus() {
        return accountStatus != null ? accountStatus : "ACTIVE";
    }

    public void setAccountStatus(String accountStatus) {
        this.accountStatus = accountStatus != null ? accountStatus : "ACTIVE";
    }
}
