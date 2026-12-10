package com.loopiaz.repository;

import com.loopiaz.model.PrivacyRequest;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PrivacyRequestRepository extends JpaRepository<PrivacyRequest, Long> {
    List<PrivacyRequest> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<PrivacyRequest> findByRequestId(String requestId);
    List<PrivacyRequest> findAllByOrderByCreatedAtDesc();
}
