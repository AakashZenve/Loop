package com.loopiaz.repository;

import com.loopiaz.model.UserSession;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserSessionRepository extends JpaRepository<UserSession, Long> {
    Optional<UserSession> findByAccessTokenHash(String accessTokenHash);
    Optional<UserSession> findByRefreshTokenHash(String refreshTokenHash);
    List<UserSession> findByFamilyId(String familyId);
    List<UserSession> findByUserIdAndRevokedFalse(Long userId);

    @Modifying
    @Query("UPDATE UserSession s SET s.revoked = true WHERE s.familyId = :familyId")
    void revokeFamily(String familyId);

    @Modifying
    @Query("UPDATE UserSession s SET s.revoked = true WHERE s.userId = :userId")
    void revokeAllForUser(Long userId);

    @Modifying
    @Query("DELETE FROM UserSession s WHERE s.userId = :userId")
    void deleteByUserId(Long userId);
}
