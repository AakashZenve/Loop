package com.loopiaz.repository;

import com.loopiaz.model.SupportTicket;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface SupportTicketRepository extends JpaRepository<SupportTicket, Long> {
    Optional<SupportTicket> findByTicketId(String ticketId);
    List<SupportTicket> findByUserIdOrderByCreatedAtDesc(Long userId);
    List<SupportTicket> findAllByOrderByCreatedAtDesc();
    long countByStatusInIgnoreCase(Collection<String> statuses);

    @Query("SELECT t FROM SupportTicket t WHERE " +
           "(:status IS NULL OR LOWER(t.status) = LOWER(:status)) AND " +
           "(:query IS NULL OR LOWER(t.requesterEmail) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(t.ticketId) LIKE LOWER(CONCAT('%', :query, '%'))) " +
           "ORDER BY t.createdAt DESC")
    List<SupportTicket> searchTickets(@Param("status") String status, @Param("query") String query, Pageable pageable);
}
