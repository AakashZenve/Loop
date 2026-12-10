package com.loopiaz.repository;

import com.loopiaz.model.SecurityAuditLog;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;

@Repository
public interface SecurityAuditLogRepository extends JpaRepository<SecurityAuditLog, Long> {
    List<SecurityAuditLog> findAllByOrderByCreatedAtDesc(Pageable pageable);
    long countBySeverityAndCreatedAtAfter(String severity, Instant after);
    long countByEventTypeAndCreatedAtAfter(String eventType, Instant after);
}
