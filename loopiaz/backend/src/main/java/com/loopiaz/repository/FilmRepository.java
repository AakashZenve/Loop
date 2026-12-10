package com.loopiaz.repository;

import com.loopiaz.model.Film;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface FilmRepository extends JpaRepository<Film, Long> {
    List<Film> findAllByOrderByCreatedAtDesc();
    List<Film> findByUserIdOrderByCreatedAtDesc(Long userId);

    @Query("SELECT f FROM Film f WHERE " +
           "(:search IS NULL OR LOWER(f.title) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(COALESCE(f.alternateTitle, '')) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(COALESCE(f.director, '')) LIKE LOWER(CONCAT('%', :search, '%')) " +
           "  OR LOWER(COALESCE(f.synopsis, '')) LIKE LOWER(CONCAT('%', :search, '%'))) AND " +
           "(:filmType IS NULL OR LOWER(f.filmType) = LOWER(:filmType)) AND " +
           "(:language IS NULL OR LOWER(f.language) = LOWER(:language)) " +
           "ORDER BY f.createdAt DESC")
    Page<Film> searchFilms(
            @Param("search") String search,
            @Param("filmType") String filmType,
            @Param("language") String language,
            Pageable pageable);
}
