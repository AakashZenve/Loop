package com.loopiaz.repository;

import com.loopiaz.model.User;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    Optional<User> findByToken(String token);
    Optional<User> findFirstByPhone(String phone);
    Optional<User> findFirstByNameIgnoreCase(String name);

    long countByWelcomeEmailSentTrue();

    @Query("SELECT u FROM User u WHERE u.phone = :e164 OR (:last10 <> '' AND u.phone LIKE CONCAT('%', :last10))")
    List<User> findPhoneCandidates(@Param("e164") String e164, @Param("last10") String last10, Pageable pageable);

    @Query("SELECT u FROM User u WHERE (:q IS NULL OR :q = '' OR LOWER(u.email) LIKE LOWER(CONCAT('%', :q, '%')) OR LOWER(u.name) LIKE LOWER(CONCAT('%', :q, '%')))")
    Page<User> searchUsersPaged(@Param("q") String q, Pageable pageable);
}
