package com.loopiaz.repository;

import com.loopiaz.model.WorkspaceNote;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface WorkspaceNoteRepository extends JpaRepository<WorkspaceNote, Long> {
    List<WorkspaceNote> findByOwnerUserIdOrderByUpdatedAtDesc(Long ownerUserId);
}
