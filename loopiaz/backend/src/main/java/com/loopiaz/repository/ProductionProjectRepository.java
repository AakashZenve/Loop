package com.loopiaz.repository;

import com.loopiaz.model.ProductionProject;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface ProductionProjectRepository extends JpaRepository<ProductionProject, Long> {
    List<ProductionProject> findByUserIdOrderByCreatedAtDesc(Long userId);
}
