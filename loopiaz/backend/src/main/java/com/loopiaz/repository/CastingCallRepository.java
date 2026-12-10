package com.loopiaz.repository;

import com.loopiaz.model.CastingCall;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;

@Repository
public interface CastingCallRepository extends JpaRepository<CastingCall, Long> {
    List<CastingCall> findAllByOrderByPostedAtDesc();
    List<CastingCall> findByActiveTrueOrderByPostedAtDesc();
    List<CastingCall> findByDepartmentIgnoreCaseAndActiveTrue(String department);
    List<CastingCall> findByUserIdOrderByPostedAtDesc(Long userId);
}
