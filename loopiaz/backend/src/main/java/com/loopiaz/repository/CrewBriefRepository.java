package com.loopiaz.repository;

import com.loopiaz.model.CrewBrief;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CrewBriefRepository extends JpaRepository<CrewBrief, Long> {
    List<CrewBrief> findBySenderUserIdOrderByCreatedAtDesc(Long senderUserId);
    List<CrewBrief> findByRecipientUserIdOrderByCreatedAtDesc(Long recipientUserId);
    List<CrewBrief> findByRecipientCrewMemberIdOrderByCreatedAtDesc(Long recipientCrewMemberId);
}
