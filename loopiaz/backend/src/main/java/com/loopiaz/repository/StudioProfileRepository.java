package com.loopiaz.repository;

import com.loopiaz.model.StudioProfile;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface StudioProfileRepository extends JpaRepository<StudioProfile, Long> {
    Optional<StudioProfile> findByUserId(Long userId);
    Optional<StudioProfile> findFirstByPageLinkIgnoreCase(String pageLink);
    Optional<StudioProfile> findFirstByFullNameIgnoreCase(String fullName);
    Optional<StudioProfile> findFirstByCrewMemberId(Long crewMemberId);

    @Query("SELECT s FROM StudioProfile s WHERE s.publishInDiscover = true AND (" +
           "LOWER(s.pageLink) = LOWER(:raw) OR " +
           "LOWER(s.fullName) = LOWER(:raw) OR " +
           "(:spaced <> '' AND LOWER(s.fullName) = LOWER(:spaced)) OR " +
           "(:compact <> '' AND (REPLACE(REPLACE(LOWER(s.fullName), ' ', ''), '-', '') = :compact " +
           "  OR REPLACE(REPLACE(LOWER(COALESCE(s.pageLink, '')), ' ', ''), '-', '') = :compact)))")
    List<StudioProfile> findPublishedMatches(
            @Param("raw") String raw,
            @Param("spaced") String spaced,
            @Param("compact") String compact,
            Pageable pageable);
}
