package com.loopiaz.repository;

import com.loopiaz.model.EmailLog;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface EmailLogRepository extends JpaRepository<EmailLog, Long> {
    List<EmailLog> findAllByOrderByCreatedAtDesc();
    List<EmailLog> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<EmailLog> findFirstByUserIdAndEmailTypeOrderByCreatedAtDesc(Long userId, String emailType);
    List<EmailLog> findByUserIdInAndEmailTypeOrderByCreatedAtDesc(Collection<Long> userIds, String emailType);
    boolean existsByUserIdAndEmailTypeAndDeliveryStatusIn(Long userId, String emailType, Collection<String> statuses);
    List<EmailLog> findByDeliveryStatusAndNextRetryAtBefore(String deliveryStatus, Instant before);
    List<EmailLog> findByDeliveryStatusInOrderByCreatedAtDesc(Collection<String> statuses);
    List<EmailLog> findByReferenceIdOrderByCreatedAtDesc(String referenceId);
    long countByDeliveryStatusIn(Collection<String> statuses);

    @Query("SELECT e FROM EmailLog e WHERE " +
           "(:q IS NULL OR :q = '' OR LOWER(e.recipient) LIKE LOWER(CONCAT('%', :q, '%')) " +
           "  OR LOWER(COALESCE(e.referenceId, '')) LIKE LOWER(CONCAT('%', :q, '%')) " +
           "  OR LOWER(e.subject) LIKE LOWER(CONCAT('%', :q, '%'))) AND " +
           "(:emailType IS NULL OR :emailType = '' OR UPPER(e.emailType) = UPPER(:emailType)) AND " +
           "(:statuses IS NULL OR e.deliveryStatus IN :statuses) " +
           "ORDER BY e.createdAt DESC")
    Page<EmailLog> searchEmailLogs(
            @Param("q") String q,
            @Param("emailType") String emailType,
            @Param("statuses") Collection<String> statuses,
            Pageable pageable);
}
