package com.loopiaz.repository;

import com.loopiaz.model.FilmiazProfile;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface FilmiazProfileRepository extends JpaRepository<FilmiazProfile, Long> {
    List<FilmiazProfile> findAllByOrderByOrderIndexAsc();
    List<FilmiazProfile> findByRoleIgnoreCase(String role);
    Optional<FilmiazProfile> findFirstByNameIgnoreCase(String name);
}
