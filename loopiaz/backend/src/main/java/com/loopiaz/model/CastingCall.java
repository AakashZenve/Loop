package com.loopiaz.model;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "casting_calls", indexes = {
        @Index(name = "idx_casting_active_posted", columnList = "active, postedAt"),
        @Index(name = "idx_casting_department", columnList = "department"),
        @Index(name = "idx_casting_user_id", columnList = "user_id")
})
public class CastingCall {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String title;

    private String projectType; // "Feature Film", "Web Series", "Short Film", "Commercial"
    private String department;
    private String roleRequired;
    private String location;
    private String compensation;
    
    @Column(length = 2000)
    private String description;

    @Column(length = 2000)
    private String requirements;

    private String deadline;
    private String postedBy;
    @Column(name = "user_id")
    private Long userId;
    private LocalDateTime postedAt = LocalDateTime.now();
    private LocalDateTime updatedAt = LocalDateTime.now();
    @Column(columnDefinition = "boolean default true not null")
    private boolean active = true;

    @Column(columnDefinition = "boolean default false not null")
    private boolean closed = false;

    public CastingCall() {}

    public CastingCall(String title, String projectType, String department, String roleRequired, String location, String compensation, String description, String requirements, String deadline, String postedBy) {
        this.title = title;
        this.projectType = projectType;
        this.department = department;
        this.roleRequired = roleRequired;
        this.location = location;
        this.compensation = compensation;
        this.description = description;
        this.requirements = requirements;
        this.deadline = deadline;
        this.postedBy = postedBy;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getProjectType() { return projectType; }
    public void setProjectType(String projectType) { this.projectType = projectType; }

    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = department; }

    public String getRoleRequired() { return roleRequired; }
    public void setRoleRequired(String roleRequired) { this.roleRequired = roleRequired; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getCompensation() { return compensation; }
    public void setCompensation(String compensation) { this.compensation = compensation; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public String getRequirements() { return requirements; }
    public void setRequirements(String requirements) { this.requirements = requirements; }

    public String getDeadline() { return deadline; }
    public void setDeadline(String deadline) { this.deadline = deadline; }

    public String getPostedBy() { return postedBy; }
    public void setPostedBy(String postedBy) { this.postedBy = postedBy; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public LocalDateTime getPostedAt() { return postedAt; }
    public void setPostedAt(LocalDateTime postedAt) { this.postedAt = postedAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }

    public boolean isClosed() { return closed; }
    public void setClosed(boolean closed) {
        this.closed = closed;
        this.active = !closed;
    }
}
