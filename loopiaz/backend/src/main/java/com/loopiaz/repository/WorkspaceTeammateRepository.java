package com.loopiaz.repository;

import com.loopiaz.model.WorkspaceTeammate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkspaceTeammateRepository extends JpaRepository<WorkspaceTeammate, Long> {
    List<WorkspaceTeammate> findByOwnerUserIdOrderByInvitedAtDesc(Long ownerUserId);
    Optional<WorkspaceTeammate> findByOwnerUserIdAndEmailIgnoreCase(Long ownerUserId, String email);
}
