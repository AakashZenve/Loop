package com.loopiaz.controller;

import com.loopiaz.model.FilmiazProfile;
import com.loopiaz.repository.FilmiazProfileRepository;
import com.loopiaz.service.CatalogCacheService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/filmiaz")
@SuppressWarnings("null")
public class FilmiazController {

    private final FilmiazProfileRepository filmiazProfileRepository;
    private final CatalogCacheService catalogCacheService;

    public FilmiazController(FilmiazProfileRepository filmiazProfileRepository, CatalogCacheService catalogCacheService) {
        this.filmiazProfileRepository = filmiazProfileRepository;
        this.catalogCacheService = catalogCacheService;
    }

    @GetMapping
    public ResponseEntity<List<FilmiazProfile>> getAllFilmiazProfiles() {
        return ResponseEntity.ok(catalogCacheService.getAllFilmiazProfiles());
    }

    @GetMapping("/{id}")
    public ResponseEntity<FilmiazProfile> getProfileById(@PathVariable Long id) {
        return filmiazProfileRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }
}
