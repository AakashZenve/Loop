package com.loopiaz.controller;

import com.loopiaz.model.Film;
import com.loopiaz.model.User;
import com.loopiaz.repository.FilmRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.FileStorageService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.data.domain.PageRequest;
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
@RequestMapping("/api/films")
@SuppressWarnings("null")
public class FilmController {

    private final FilmRepository filmRepository;
    private final FileStorageService fileStorageService;
    private final AuthService authService;

    public FilmController(
            FilmRepository filmRepository,
            FileStorageService fileStorageService,
            AuthService authService) {
        this.filmRepository = filmRepository;
        this.fileStorageService = fileStorageService;
        this.authService = authService;
    }

    @GetMapping
    public ResponseEntity<List<Film>> getAllFilms(
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String filmType,
            @RequestParam(required = false) String language,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "100") int size) {
        String cleanSearch = (search != null && !search.isBlank()) ? search.trim() : null;
        String cleanType = (filmType != null && !filmType.isBlank() && !"All types".equalsIgnoreCase(filmType))
                ? filmType.trim() : null;
        String cleanLang = (language != null && !language.isBlank() && !"All languages".equalsIgnoreCase(language))
                ? language.trim() : null;
        int safePage = Math.max(0, page);
        int safeSize = Math.min(200, Math.max(1, size));
        return ResponseEntity.ok(
                filmRepository.searchFilms(cleanSearch, cleanType, cleanLang, PageRequest.of(safePage, safeSize))
                        .getContent());
    }

    @GetMapping("/{id}")
    public ResponseEntity<Film> getFilmById(@PathVariable Long id) {
        return filmRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping(value = "/poster", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<?> uploadPoster(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam("file") MultipartFile file,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        try {
            String posterUrl = fileStorageService.storeFilmPoster(file, user.getId());
            return ResponseEntity.ok(Map.of("success", true, "posterUrl", posterUrl));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        } catch (IOException ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("success", false, "error", "Could not save film poster."));
        }
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> createFilm(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        String title = str(payload.get("title"));
        if (title.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Film title is required."));
        }

        String posterUrl = str(payload.get("posterUrl"));
        if (!posterUrl.isEmpty() && !isValidMediaRef(posterUrl)) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Poster URL must start with http://, https://, or be an uploaded image."));
        }
        String watchLink = str(payload.get("watchLink"));
        if (!watchLink.isEmpty() && !isValidHttpUrl(watchLink)) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Watch link must start with http:// or https://."));
        }

        Film film = new Film();
        film.setUserId(user.getId());
        film.setTitle(title);
        film.setAlternateTitle(str(payload.get("alternateTitle")));
        film.setReleaseYear(fallback(str(payload.get("year") != null ? payload.get("year") : payload.get("releaseYear")), "2026"));
        film.setFilmType(fallback(str(payload.get("filmType")), "Feature Film"));
        film.setLanguage(fallback(str(payload.get("language")), "Tamil"));
        film.setDirector(str(payload.get("director")));
        film.setCinematographer(str(payload.get("cinematographer")));
        film.setEditor(str(payload.get("editor")));
        film.setComposer(str(payload.get("composer")));
        film.setSynopsis(str(payload.get("synopsis")));
        film.setPosterUrl(posterUrl);
        film.setWatchLink(watchLink);
        film.setCreatedAt(Instant.now());
        film.setUpdatedAt(Instant.now());

        film = filmRepository.save(film);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "message", "Film published.",
                "film", film
        ));
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> updateFilm(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<Film> opt = filmRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Film not found."));
        }

        Film film = opt.get();
        if (!film.getUserId().equals(user.getId())) {
            return authService.forbidden("You can only edit films you added.");
        }

        String title = str(payload.get("title"));
        if (payload.containsKey("title") && title.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Film title cannot be empty."));
        }
        String posterUrl = str(payload.get("posterUrl"));
        if (payload.containsKey("posterUrl") && !posterUrl.isEmpty() && !isValidMediaRef(posterUrl)) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Poster URL must start with http://, https://, or be an uploaded image."));
        }
        String watchLink = str(payload.get("watchLink"));
        if (payload.containsKey("watchLink") && !watchLink.isEmpty() && !isValidHttpUrl(watchLink)) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Watch link must start with http:// or https://."));
        }

        if (!title.isEmpty()) film.setTitle(title);
        if (payload.containsKey("alternateTitle")) film.setAlternateTitle(str(payload.get("alternateTitle")));
        if (payload.containsKey("year") || payload.containsKey("releaseYear")) {
            film.setReleaseYear(fallback(str(payload.get("year") != null ? payload.get("year") : payload.get("releaseYear")), "2026"));
        }
        if (payload.containsKey("filmType")) film.setFilmType(fallback(str(payload.get("filmType")), "Feature Film"));
        if (payload.containsKey("language")) film.setLanguage(fallback(str(payload.get("language")), "Tamil"));
        if (payload.containsKey("director")) film.setDirector(str(payload.get("director")));
        if (payload.containsKey("cinematographer")) film.setCinematographer(str(payload.get("cinematographer")));
        if (payload.containsKey("editor")) film.setEditor(str(payload.get("editor")));
        if (payload.containsKey("composer")) film.setComposer(str(payload.get("composer")));
        if (payload.containsKey("synopsis")) film.setSynopsis(str(payload.get("synopsis")));
        if (payload.containsKey("posterUrl")) {
            String prev = film.getPosterUrl();
            if (prev != null && !prev.equals(posterUrl) && prev.startsWith("/uploads/films/")) {
                fileStorageService.deleteLocalFile(prev);
            }
            film.setPosterUrl(posterUrl);
        }
        if (payload.containsKey("watchLink")) film.setWatchLink(watchLink);
        film.setUpdatedAt(Instant.now());

        film = filmRepository.save(film);
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Film updated.",
                "film", film
        ));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deleteFilm(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<Film> opt = filmRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Film not found."));
        }

        Film film = opt.get();
        if (!film.getUserId().equals(user.getId())) {
            return authService.forbidden("You can only delete films you added.");
        }

        if (film.getPosterUrl() != null && film.getPosterUrl().startsWith("/uploads/films/")) {
            fileStorageService.deleteLocalFile(film.getPosterUrl());
        }
        filmRepository.delete(film);
        return ResponseEntity.ok(Map.of("success", true, "message", "Film deleted."));
    }

    private String str(Object o) {
        return o == null ? "" : o.toString().trim();
    }

    private String fallback(String val, String def) {
        return val.isEmpty() ? def : val;
    }

    private boolean isValidHttpUrl(String url) {
        String lower = url.toLowerCase(Locale.ROOT);
        return lower.startsWith("http://") || lower.startsWith("https://");
    }

    private boolean isValidMediaRef(String url) {
        String lower = url.toLowerCase(Locale.ROOT);
        return lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("/uploads/");
    }
}
