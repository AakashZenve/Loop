package com.loopiaz.repository;

import com.loopiaz.model.FilmCredit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FilmCreditRepository extends JpaRepository<FilmCredit, Long> {
    List<FilmCredit> findByUserIdOrderByCreatedAtDesc(Long userId);
}
