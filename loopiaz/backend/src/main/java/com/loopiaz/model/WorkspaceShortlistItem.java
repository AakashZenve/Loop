package com.loopiaz.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "workspace_shortlists")
public class WorkspaceShortlistItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "owner_user_id", nullable = false)
    private Long ownerUserId;

    @Column(name = "project_id")
    private Long projectId;

    @Column(name = "crew_member_id")
    private Long crewMemberId;

    @Column(nullable = false, length = 160)
    private String candidateName;

    @Column(length = 120)
    private String candidateRole;

    @Column(length = 32, nullable = false)
    private String status = "SHORTLISTED";

    @Column(length = 1000)
    private String notes;

    private Instant createdAt = Instant.now();

    public WorkspaceShortlistItem() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Long getOwnerUserId() { return ownerUserId; }
    public void setOwnerUserId(Long ownerUserId) { this.ownerUserId = ownerUserId; }

    public Long getProjectId() { return projectId; }
    public void setProjectId(Long projectId) { this.projectId = projectId; }

    public Long getCrewMemberId() { return crewMemberId; }
    public void setCrewMemberId(Long crewMemberId) { this.crewMemberId = crewMemberId; }

    public String getCandidateName() { return candidateName; }
    public void setCandidateName(String candidateName) { this.candidateName = candidateName; }

    public String getCandidateRole() { return candidateRole; }
    public void setCandidateRole(String candidateRole) { this.candidateRole = candidateRole; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }

    public Instant getCreatedAt() { return createdAt; }
    public void setCreatedAt(Instant createdAt) { this.createdAt = createdAt; }
}
