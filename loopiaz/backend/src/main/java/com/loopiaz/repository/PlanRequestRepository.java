package com.loopiaz.repository;

import com.loopiaz.model.PlanRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

@Repository
public interface PlanRequestRepository extends JpaRepository<PlanRequest, Long> {
    List<PlanRequest> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<PlanRequest> findByUserIdAndCategoryAndStatus(Long userId, String category, String status);
    List<PlanRequest> findByUserIdAndStatus(Long userId, String status);
    List<PlanRequest> findByStatusAndExpiresAtBefore(String status, Instant before);
    List<PlanRequest> findByStatusAndExpiresAtBetweenAndExpiryWarningSentAtIsNull(String status, Instant start, Instant end);
    List<PlanRequest> findByStatusAndPlanCodeIn(String status, Collection<String> planCodes);
}
