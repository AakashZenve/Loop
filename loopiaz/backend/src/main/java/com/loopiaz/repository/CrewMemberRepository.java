package com.loopiaz.repository;

import com.loopiaz.model.CrewMember;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface CrewMemberRepository extends JpaRepository<CrewMember, Long> {
    Optional<CrewMember> findByUserId(Long userId);
    Optional<CrewMember> findFirstByNameIgnoreCase(String name);
    Optional<CrewMember> findFirstByRegisteredTrueAndNameIgnoreCase(String name);
    @Query("SELECT c FROM CrewMember c WHERE c.registered = true AND (" +
           "LOWER(c.name) = LOWER(:raw) OR " +
           "(:spaced <> '' AND LOWER(c.name) = LOWER(:spaced)) OR " +
           "(:compact <> '' AND REPLACE(REPLACE(LOWER(c.name), ' ', ''), '-', '') = :compact))")
    List<CrewMember> findRegisteredMatches(
            @Param("raw") String raw,
            @Param("spaced") String spaced,
            @Param("compact") String compact,
            Pageable pageable);
    List<CrewMember> findByFeaturedTrue();
    List<CrewMember> findByRegisteredTrue();
    Page<CrewMember> findByRegisteredTrue(Pageable pageable);
    List<CrewMember> findByRegisteredTrueAndIdGreaterThanOrderByIdAsc(Long id, Pageable pageable);
    List<CrewMember> findByDepartmentIgnoreCase(String department);
    List<CrewMember> findByRoleIgnoreCase(String role);

    @Query("SELECT c FROM CrewMember c WHERE c.registered = true AND c.id > :afterId AND " +
           "(:dept IS NULL OR LOWER(c.department) = LOWER(:dept) OR LOWER(c.role) = LOWER(:dept)) AND " +
           "(:loc IS NULL OR LOWER(c.location) LIKE LOWER(CONCAT('%', :loc, '%'))) AND " +
           "(:query IS NULL OR LOWER(c.name) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(c.bio) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(c.languages) LIKE LOWER(CONCAT('%', :query, '%'))) " +
           "ORDER BY c.id ASC")
    List<CrewMember> searchCrewAfterId(@Param("dept") String dept, @Param("loc") String loc, @Param("query") String query, @Param("afterId") Long afterId, Pageable pageable);

    @Query("SELECT c FROM CrewMember c WHERE c.registered = true AND " +
           "(:dept IS NULL OR LOWER(c.department) = LOWER(:dept) OR LOWER(c.role) = LOWER(:dept)) AND " +
           "(:loc IS NULL OR LOWER(c.location) LIKE LOWER(CONCAT('%', :loc, '%'))) AND " +
           "(:query IS NULL OR LOWER(c.name) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(c.bio) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(c.languages) LIKE LOWER(CONCAT('%', :query, '%')))")
    List<CrewMember> searchCrew(@Param("dept") String dept, @Param("loc") String loc, @Param("query") String query);

    @Query("SELECT c FROM CrewMember c WHERE c.registered = true AND " +
           "(:dept IS NULL OR LOWER(c.department) = LOWER(:dept) OR LOWER(c.role) = LOWER(:dept)) AND " +
           "(:loc IS NULL OR LOWER(c.location) LIKE LOWER(CONCAT('%', :loc, '%'))) AND " +
           "(:query IS NULL OR LOWER(c.name) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(c.bio) LIKE LOWER(CONCAT('%', :query, '%')) OR LOWER(c.languages) LIKE LOWER(CONCAT('%', :query, '%')))")
    Page<CrewMember> searchCrewPaged(@Param("dept") String dept, @Param("loc") String loc, @Param("query") String query, Pageable pageable);
}
