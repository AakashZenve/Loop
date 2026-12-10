package com.loopiaz.controller;

import com.loopiaz.model.PortfolioItem;
import com.loopiaz.model.User;
import com.loopiaz.repository.PortfolioItemRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.FileStorageService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/portfolio")
@SuppressWarnings("null")
public class PortfolioController {

    private final PortfolioItemRepository portfolioItemRepository;
    private final FileStorageService fileStorageService;
    private final AuthService authService;

    public PortfolioController(
            PortfolioItemRepository portfolioItemRepository,
            FileStorageService fileStorageService,
            AuthService authService) {
        this.portfolioItemRepository = portfolioItemRepository;
        this.fileStorageService = fileStorageService;
        this.authService = authService;
    }

    @GetMapping
    public ResponseEntity<?> listMyPortfolio(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        List<PortfolioItem> items = portfolioItemRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        return ResponseEntity.ok(Map.of("success", true, "items", items));
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<?> uploadPortfolioWork(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "title", required = false) String title,
            @RequestParam(value = "description", required = false) String description,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        try {
            FileStorageService.StoredPortfolioFile stored = fileStorageService.storePortfolioWork(file, user.getId());

            String resolvedTitle = (title != null && !title.trim().isEmpty())
                    ? title.trim()
                    : stored.originalFilename();

            PortfolioItem item = new PortfolioItem();
            item.setUserId(user.getId());
            item.setTitle(resolvedTitle);
            item.setDescription(description != null ? description.trim() : "");
            item.setItemType(stored.mediaType());
            item.setSourceType("UPLOAD");
            item.setFileUrl(stored.fileUrl());
            item.setOriginalFilename(stored.originalFilename());
            item.setMimeType(stored.mimeType());
            item.setFileSize(stored.fileSize());
            item.setCreatedAt(Instant.now());
            item.setUpdatedAt(Instant.now());

            item = portfolioItemRepository.save(item);
            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                    "success", true,
                    "message", "Portfolio work uploaded successfully.",
                    "item", item
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        } catch (IOException ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("success", false, "error", "Could not store portfolio file on server."));
        }
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> addUrlPortfolioItem(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        String title = payload.get("title") != null ? payload.get("title").trim() : "";
        String externalUrl = payload.get("externalUrl") != null ? payload.get("externalUrl").trim() : "";
        String description = payload.get("description") != null ? payload.get("description").trim() : "";
        String itemType = payload.get("itemType") != null ? payload.get("itemType").trim().toUpperCase(Locale.ROOT) : "URL";

        if (title.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Portfolio item title is required."));
        }
        String lowerUrl = externalUrl.toLowerCase(Locale.ROOT);
        if (externalUrl.isEmpty() || (!lowerUrl.startsWith("http://") && !lowerUrl.startsWith("https://"))) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Please enter a valid URL starting with http:// or https://."));
        }

        PortfolioItem item = new PortfolioItem();
        item.setUserId(user.getId());
        item.setTitle(title);
        item.setDescription(description);
        item.setItemType(itemType.isEmpty() ? "URL" : itemType);
        item.setSourceType("URL");
        item.setExternalUrl(externalUrl);
        item.setCreatedAt(Instant.now());
        item.setUpdatedAt(Instant.now());

        item = portfolioItemRepository.save(item);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "message", "Portfolio link saved.",
                "item", item
        ));
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> updatePortfolioItem(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, String> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<PortfolioItem> itemOpt = portfolioItemRepository.findById(id);
        if (itemOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Portfolio item not found."));
        }

        PortfolioItem item = itemOpt.get();
        if (!item.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot edit another user's portfolio item.");
        }

        if (payload.containsKey("title")) {
            String title = payload.get("title") != null ? payload.get("title").trim() : "";
            if (title.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Title cannot be empty."));
            }
            item.setTitle(title);
        }
        if (payload.containsKey("description")) {
            item.setDescription(payload.get("description") != null ? payload.get("description").trim() : "");
        }
        if ("URL".equals(item.getSourceType()) && payload.containsKey("externalUrl")) {
            String externalUrl = payload.get("externalUrl") != null ? payload.get("externalUrl").trim() : "";
            String lower = externalUrl.toLowerCase(Locale.ROOT);
            if (externalUrl.isEmpty() || (!lower.startsWith("http://") && !lower.startsWith("https://"))) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Please enter a valid http:// or https:// URL."));
            }
            item.setExternalUrl(externalUrl);
        }

        item.setUpdatedAt(Instant.now());
        item = portfolioItemRepository.save(item);

        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Portfolio item updated.",
                "item", item
        ));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deletePortfolioItem(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<PortfolioItem> itemOpt = portfolioItemRepository.findById(id);
        if (itemOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Portfolio item not found."));
        }

        PortfolioItem item = itemOpt.get();
        if (!item.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot delete another user's portfolio item.");
        }

        if ("UPLOAD".equals(item.getSourceType())) {
            fileStorageService.deleteLocalFile(item.getFileUrl());
        }
        portfolioItemRepository.delete(item);

        return ResponseEntity.ok(Map.of("success", true, "message", "Portfolio item deleted."));
    }
}
