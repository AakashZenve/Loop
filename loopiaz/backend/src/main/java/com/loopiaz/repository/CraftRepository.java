package com.loopiaz.repository;

import com.loopiaz.model.Craft;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;
import java.util.List;
import java.util.Optional;

@Repository
public interface CraftRepository extends JpaRepository<Craft, Long> {
    List<Craft> findAllByOrderByOrderIndexAsc();
    Optional<Craft> findByNumber(String number);
}
