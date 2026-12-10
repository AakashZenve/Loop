package com.loopiaz.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "production_projects")
public class ProductionProject {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false)
    private Long userId;

    @Column(nullable = false)
    private String title;

    private String format = "Feature film";
    private String status = "Draft";

    @Column(length = 2000)
    private String logline;

    private String location;
    private String targetStartDate;

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public ProductionProject() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }

    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }

    public String getFormat() { return format; }
    public void setFormat(String format) { this.format = format; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getLogline() { return logline; }
    public void setLogline(String logline) { this.logline = logline; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getTargetStartDate() { return targetStartDate; }
    public void setTargetStartDate(String targetStartDate) { this.targetStartDate = targetStartDate; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
