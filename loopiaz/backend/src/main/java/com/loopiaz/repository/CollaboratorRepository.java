package com.loopiaz.repository;

import com.loopiaz.model.Collaborator;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CollaboratorRepository extends JpaRepository<Collaborator, Long> {
    List<Collaborator> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<Collaborator> findByLinkedUserId(Long linkedUserId);
}
