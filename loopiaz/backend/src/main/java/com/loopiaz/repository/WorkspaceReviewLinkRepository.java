package com.loopiaz.repository;

import com.loopiaz.model.WorkspaceReviewLink;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkspaceReviewLinkRepository extends JpaRepository<WorkspaceReviewLink, Long> {
    List<WorkspaceReviewLink> findByOwnerUserIdOrderByCreatedAtDesc(Long ownerUserId);
    Optional<WorkspaceReviewLink> findByToken(String token);
}
