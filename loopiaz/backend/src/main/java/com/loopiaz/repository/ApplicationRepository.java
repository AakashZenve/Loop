package com.loopiaz.repository;

import com.loopiaz.model.Application;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface ApplicationRepository extends JpaRepository<Application, Long> {
    List<Application> findByCastingCallIdOrderByAppliedAtDesc(Long castingCallId);
    List<Application> findByApplicantUserId(Long applicantUserId);
    boolean existsByCastingCallIdAndApplicantUserId(Long castingCallId, Long applicantUserId);
    boolean existsByCastingCallIdAndEmailIgnoreCase(Long castingCallId, String email);
}
