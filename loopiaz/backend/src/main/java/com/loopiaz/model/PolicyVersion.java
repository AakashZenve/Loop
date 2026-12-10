package com.loopiaz.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(
        name = "policy_versions",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_policy_type_version", columnNames = {"policy_type", "version"})
        },
        indexes = {
                @Index(name = "idx_policy_versions_active", columnList = "policy_type, is_active")
        }
)
public class PolicyVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "policy_type", nullable = false, length = 64)
    private String policyType;

    @Column(nullable = false, length = 32)
    private String version;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(name = "summary_of_changes", length = 2000)
    private String summaryOfChanges;

    @Column(name = "material_update", nullable = false)
    private boolean materialUpdate = true;

    @Column(name = "effective_at", nullable = false)
    private Instant effectiveAt = Instant.now();

    @Column(name = "published_by_user_id")
    private Long publishedByUserId;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public PolicyVersion() {}

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getPolicyType() {
        return policyType;
    }

    public void setPolicyType(String policyType) {
        this.policyType = policyType;
    }

    public String getVersion() {
        return version;
    }

    public void setVersion(String version) {
        this.version = version;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getSummaryOfChanges() {
        return summaryOfChanges;
    }

    public void setSummaryOfChanges(String summaryOfChanges) {
        this.summaryOfChanges = summaryOfChanges;
    }

    public boolean isMaterialUpdate() {
        return materialUpdate;
    }

    public void setMaterialUpdate(boolean materialUpdate) {
        this.materialUpdate = materialUpdate;
    }

    public Instant getEffectiveAt() {
        return effectiveAt;
    }

    public void setEffectiveAt(Instant effectiveAt) {
        this.effectiveAt = effectiveAt;
    }

    public Long getPublishedByUserId() {
        return publishedByUserId;
    }

    public void setPublishedByUserId(Long publishedByUserId) {
        this.publishedByUserId = publishedByUserId;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }
}
