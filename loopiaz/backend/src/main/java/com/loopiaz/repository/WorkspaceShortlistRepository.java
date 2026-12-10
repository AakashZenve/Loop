package com.loopiaz.repository;

import com.loopiaz.model.WorkspaceShortlistItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface WorkspaceShortlistRepository extends JpaRepository<WorkspaceShortlistItem, Long> {
    List<WorkspaceShortlistItem> findByOwnerUserIdOrderByCreatedAtDesc(Long ownerUserId);
    List<WorkspaceShortlistItem> findByOwnerUserIdAndProjectIdOrderByCreatedAtDesc(Long ownerUserId, Long projectId);
}
