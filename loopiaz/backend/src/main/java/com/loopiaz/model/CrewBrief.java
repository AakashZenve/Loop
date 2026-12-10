package com.loopiaz.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "crew_briefs")
public class CrewBrief {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "sender_user_id", nullable = false)
    private Long senderUserId;

    private String senderName;

    @Column(name = "recipient_user_id")
    private Long recipientUserId;

    @Column(name = "recipient_crew_member_id")
    private Long recipientCrewMemberId;

    private String recipientName;

    @Column(name = "project_id")
    private Long projectId;

    @Column(nullable = false)
    private String projectTitle;

    private String shootDates;
    private String location;
    private String compensation;
    private String department;

    @Column(length = 4000)
    private String details;

    // SENT, ACCEPTED, DECLINED, ARCHIVED
    @Column(nullable = false)
    private String status = "SENT";

    private Instant createdAt = Instant.now();
    private Instant updatedAt = Instant.now();

    public CrewBrief() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getSenderUserId() { return senderUserId; }
    public void setSenderUserId(Long senderUserId) { this.senderUserId = senderUserId; }

    public String getSenderName() { return senderName; }
    public void setSenderName(String senderName) { this.senderName = senderName; }

    public Long getRecipientUserId() { return recipientUserId; }
    public void setRecipientUserId(Long recipientUserId) { this.recipientUserId = recipientUserId; }

    public Long getRecipientCrewMemberId() { return recipientCrewMemberId; }
    public void setRecipientCrewMemberId(Long recipientCrewMemberId) { this.recipientCrewMemberId = recipientCrewMemberId; }

    public String getRecipientName() { return recipientName; }
    public void setRecipientName(String recipientName) { this.recipientName = recipientName; }

    public Long getProjectId() { return projectId; }
    public void setProjectId(Long projectId) { this.projectId = projectId; }

    public String getProjectTitle() { return projectTitle; }
    public void setProjectTitle(String projectTitle) { this.projectTitle = projectTitle; }

    public String getShootDates() { return shootDates; }
    public void setShootDates(String shootDates) { this.shootDates = shootDates; }

    public String getLocation() { return location; }
    public void setLocation(String location) { this.location = location; }

    public String getCompensation() { return compensation; }
    public void setCompensation(String compensation) { this.compensation = compensation; }

    public String getDepartment() { return department; }
    public void setDepartment(String department) { this.department = department; }

    public String getDetails() { return details; }
    public void setDetails(String details) { this.details = details; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }

    public Instant getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(Instant updatedAt) { this.updatedAt = updatedAt; }
}
