package com.loopiaz.repository;

import com.loopiaz.model.CrewBriefReply;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface CrewBriefReplyRepository extends JpaRepository<CrewBriefReply, Long> {
    List<CrewBriefReply> findByBriefIdOrderByCreatedAtAsc(Long briefId);
    List<CrewBriefReply> findByBriefIdInOrderByCreatedAtAsc(Collection<Long> briefIds);
    void deleteByBriefId(Long briefId);
}
