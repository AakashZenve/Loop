package com.loopiaz.controller;

import com.loopiaz.model.Craft;
import com.loopiaz.repository.CraftRepository;
import com.loopiaz.service.CatalogCacheService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/crafts")
public class CraftController {

    private final CraftRepository craftRepository;
    private final CatalogCacheService catalogCacheService;

    public CraftController(CraftRepository craftRepository, CatalogCacheService catalogCacheService) {
        this.craftRepository = craftRepository;
        this.catalogCacheService = catalogCacheService;
    }

    @GetMapping
    public ResponseEntity<List<Craft>> getAllCrafts() {
        return ResponseEntity.ok(catalogCacheService.getAllCrafts());
    }

    @GetMapping("/{number}")
    public ResponseEntity<Craft> getCraftByNumber(@PathVariable String number) {
        return craftRepository.findByNumber(number)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }
}
