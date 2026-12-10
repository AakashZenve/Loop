package com.loopiaz.repository;

import com.loopiaz.model.GalleryPhoto;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface GalleryPhotoRepository extends JpaRepository<GalleryPhoto, Long> {
    List<GalleryPhoto> findByUserIdOrderByOrderIndexAscCreatedAtAsc(Long userId);
    long countByUserId(Long userId);
}
