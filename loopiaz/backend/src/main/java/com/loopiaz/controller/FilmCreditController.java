package com.loopiaz.controller;

import com.loopiaz.model.Collaborator;
import com.loopiaz.model.CrewMember;
import com.loopiaz.model.FilmCredit;
import com.loopiaz.model.StudioProfile;
import com.loopiaz.model.User;
import com.loopiaz.repository.CollaboratorRepository;
import com.loopiaz.repository.CrewMemberRepository;
import com.loopiaz.repository.FilmCreditRepository;
import com.loopiaz.repository.StudioProfileRepository;
import com.loopiaz.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api")
@SuppressWarnings("null")
public class FilmCreditController {

    private final FilmCreditRepository filmCreditRepository;
    private final CollaboratorRepository collaboratorRepository;
    private final StudioProfileRepository studioProfileRepository;
    private final CrewMemberRepository crewMemberRepository;
    private final AuthService authService;

    public FilmCreditController(
            FilmCreditRepository filmCreditRepository,
            CollaboratorRepository collaboratorRepository,
            StudioProfileRepository studioProfileRepository,
            CrewMemberRepository crewMemberRepository,
            AuthService authService) {
        this.filmCreditRepository = filmCreditRepository;
        this.collaboratorRepository = collaboratorRepository;
        this.studioProfileRepository = studioProfileRepository;
        this.crewMemberRepository = crewMemberRepository;
        this.authService = authService;
    }

    @GetMapping("/credits")
    public ResponseEntity<?> getMyCredits(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        List<FilmCredit> credits = filmCreditRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        return ResponseEntity.ok(Map.of("success", true, "credits", credits));
    }

    @PostMapping("/credits")
    @Transactional
    public ResponseEntity<?> createCredit(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        String title = str(payload.get("title"));
        String format = str(payload.get("format"));
        String year = str(payload.get("year") != null ? payload.get("year") : payload.get("releaseYear"));
        String role = str(payload.get("role"));
        String watchLink = str(payload.get("watchLink"));
        String notes = str(payload.get("notes"));

        if (title.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Film or project title is required."));
        }
        if (!watchLink.isEmpty() && !isValidHttpUrl(watchLink)) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Watch link must start with http:// or https://."));
        }

        FilmCredit credit = new FilmCredit();
        credit.setUserId(user.getId());
        credit.setTitle(title);
        credit.setFormat(format.isEmpty() ? "Feature film" : format);
        credit.setReleaseYear(year.isEmpty() ? "2026" : year);
        credit.setRole(role.isEmpty() ? (user.getRole() != null ? user.getRole() : "Creator") : role);
        credit.setWatchLink(watchLink);
        credit.setNotes(notes);
        credit.setConfirmed(true);
        credit.setCreatedAt(Instant.now());
        credit.setUpdatedAt(Instant.now());

        credit = filmCreditRepository.save(credit);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "message", "Film credit saved.",
                "credit", credit
        ));
    }

    @PutMapping("/credits/{id}")
    @Transactional
    public ResponseEntity<?> updateCredit(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<FilmCredit> opt = filmCreditRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Film credit not found."));
        }

        FilmCredit credit = opt.get();
        if (!credit.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot edit another user's film credit.");
        }

        String title = str(payload.get("title"));
        String format = str(payload.get("format"));
        String year = str(payload.get("year") != null ? payload.get("year") : payload.get("releaseYear"));
        String role = str(payload.get("role"));
        String watchLink = str(payload.get("watchLink"));
        String notes = str(payload.get("notes"));

        if (title.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Film or project title is required."));
        }
        if (!watchLink.isEmpty() && !isValidHttpUrl(watchLink)) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Watch link must start with http:// or https://."));
        }

        credit.setTitle(title);
        if (!format.isEmpty()) credit.setFormat(format);
        if (!year.isEmpty()) credit.setReleaseYear(year);
        if (!role.isEmpty()) credit.setRole(role);
        credit.setWatchLink(watchLink);
        credit.setNotes(notes);
        credit.setUpdatedAt(Instant.now());

        credit = filmCreditRepository.save(credit);
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Film credit updated.",
                "credit", credit
        ));
    }

    @DeleteMapping("/credits/{id}")
    @Transactional
    public ResponseEntity<?> deleteCredit(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<FilmCredit> opt = filmCreditRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Film credit not found."));
        }

        FilmCredit credit = opt.get();
        if (!credit.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot delete another user's film credit.");
        }

        filmCreditRepository.delete(credit);
        return ResponseEntity.ok(Map.of("success", true, "message", "Film credit deleted."));
    }

    // ==================== COLLABORATORS ====================

    @GetMapping("/collaborators")
    public ResponseEntity<?> getMyCollaborators(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        List<Collaborator> list = collaboratorRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        return ResponseEntity.ok(Map.of("success", true, "collaborators", list));
    }

    @PostMapping("/collaborators")
    @Transactional
    public ResponseEntity<?> addCollaborator(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        String name = str(payload.get("name"));
        String bio = str(payload.get("bio"));
        if (name.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Collaborator name is required."));
        }
        if (name.length() > 255) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Collaborator name must be 255 characters or less."));
        }
        if (bio.length() > 1000) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Short biography must be 1000 characters or less."));
        }

        Long requestedLinkedUserId = payload.get("linkedUserId") instanceof Number n ? n.longValue() : null;
        Optional<ResolvedPortfolioPerson> resolvedOpt = resolvePortfolioPerson(name, requestedLinkedUserId, user);
        if (resolvedOpt.isEmpty()) {
            String msg = (requestedLinkedUserId != null && requestedLinkedUserId.equals(user.getId()))
                    ? "Please create or save your Creator Studio portfolio before linking it."
                    : "No Loopiaz portfolio account found for \"" + name + "\". Only people with an existing Loopiaz portfolio account can be added.";
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", msg));
        }

        ResolvedPortfolioPerson resolved = resolvedOpt.get();
        List<Collaborator> existing = collaboratorRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        boolean duplicateName = existing.stream()
                .anyMatch(c -> c.getName() != null && c.getName().trim().equalsIgnoreCase(resolved.name()));
        if (duplicateName) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("success", false, "error", "A person with this name is already added."));
        }
        if (resolved.linkedUserId() != null && existing.stream().anyMatch(c -> resolved.linkedUserId().equals(c.getLinkedUserId()))) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("success", false, "error", "This portfolio account is already added."));
        }

        Collaborator collab = new Collaborator();
        collab.setUserId(user.getId());
        collab.setName(resolved.name());
        collab.setBio(bio);
        if (resolved.linkedUserId() != null) {
            collab.setLinkedUserId(resolved.linkedUserId());
        }
        collab.setCreatedAt(Instant.now());
        collab = collaboratorRepository.save(collab);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "message", "Person added.",
                "collaborator", collab
        ));
    }

    @PutMapping("/collaborators/{id}")
    @Transactional
    public ResponseEntity<?> updateCollaborator(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<Collaborator> opt = collaboratorRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Collaborator not found."));
        }

        Collaborator collab = opt.get();
        if (!collab.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot edit another user's collaborator.");
        }

        String name = str(payload.get("name"));
        String bio = str(payload.get("bio"));
        if (name.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Collaborator name is required."));
        }
        if (name.length() > 255) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Collaborator name must be 255 characters or less."));
        }
        if (bio.length() > 1000) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Short biography must be 1000 characters or less."));
        }

        Optional<ResolvedPortfolioPerson> resolvedOpt = resolvePortfolioPerson(name, null, user);
        if (resolvedOpt.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "No Loopiaz portfolio account found for \"" + name + "\". Only people with an existing Loopiaz portfolio account can be saved."
            ));
        }
        ResolvedPortfolioPerson resolved = resolvedOpt.get();

        List<Collaborator> existing = collaboratorRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        boolean duplicateName = existing.stream()
                .anyMatch(c -> !c.getId().equals(id) && c.getName() != null && c.getName().trim().equalsIgnoreCase(resolved.name()));
        if (duplicateName) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("success", false, "error", "Another person with this name already exists."));
        }

        collab.setName(resolved.name());
        collab.setBio(bio);
        collab.setLinkedUserId(resolved.linkedUserId());
        collab = collaboratorRepository.save(collab);

        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Person updated.",
                "collaborator", collab
        ));
    }

    @DeleteMapping("/collaborators/{id}")
    @Transactional
    public ResponseEntity<?> deleteCollaborator(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<Collaborator> opt = collaboratorRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Collaborator not found."));
        }

        Collaborator collab = opt.get();
        if (!collab.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot remove another user's collaborator.");
        }

        collaboratorRepository.delete(collab);
        return ResponseEntity.ok(Map.of("success", true, "message", "Collaborator removed."));
    }

    private record ResolvedPortfolioPerson(String name, Long linkedUserId) {}

    private Optional<ResolvedPortfolioPerson> resolvePortfolioPerson(String rawQuery, Long requestedLinkedUserId, User currentUser) {
        if (requestedLinkedUserId != null && requestedLinkedUserId.equals(currentUser.getId())) {
            Optional<StudioProfile> ownStudio = studioProfileRepository.findByUserId(currentUser.getId());
            if (ownStudio.isPresent()) {
                String canonical = str(ownStudio.get().getFullName());
                return Optional.of(new ResolvedPortfolioPerson(canonical.isEmpty() ? rawQuery : canonical, currentUser.getId()));
            }
            Optional<CrewMember> ownCrew = crewMemberRepository.findByUserId(currentUser.getId())
                    .filter(CrewMember::isRegistered);
            if (ownCrew.isPresent()) {
                String canonical = str(ownCrew.get().getName());
                return Optional.of(new ResolvedPortfolioPerson(canonical.isEmpty() ? rawQuery : canonical, currentUser.getId()));
            }
            return Optional.empty();
        }

        Optional<StudioProfile> byPageLink = studioProfileRepository.findFirstByPageLinkIgnoreCase(rawQuery)
                .filter(p -> p.isPublishInDiscover() || p.getUserId().equals(currentUser.getId()));
        if (byPageLink.isPresent()) {
            StudioProfile p = byPageLink.get();
            String canonical = str(p.getFullName());
            return Optional.of(new ResolvedPortfolioPerson(canonical.isEmpty() ? rawQuery : canonical, p.getUserId()));
        }

        Optional<StudioProfile> byFullName = studioProfileRepository.findFirstByFullNameIgnoreCase(rawQuery)
                .filter(p -> p.isPublishInDiscover() || p.getUserId().equals(currentUser.getId()));
        if (byFullName.isPresent()) {
            StudioProfile p = byFullName.get();
            String canonical = str(p.getFullName());
            return Optional.of(new ResolvedPortfolioPerson(canonical.isEmpty() ? rawQuery : canonical, p.getUserId()));
        }

        Optional<CrewMember> byCrewName = crewMemberRepository.findFirstByRegisteredTrueAndNameIgnoreCase(rawQuery);
        if (byCrewName.isPresent()) {
            CrewMember c = byCrewName.get();
            String canonical = str(c.getName());
            return Optional.of(new ResolvedPortfolioPerson(canonical.isEmpty() ? rawQuery : canonical, c.getUserId()));
        }

        return Optional.empty();
    }

    private String str(Object o) {
        return o == null ? "" : o.toString().trim();
    }

    private boolean isValidHttpUrl(String url) {
        String lower = url.toLowerCase(Locale.ROOT);
        return lower.startsWith("http://") || lower.startsWith("https://");
    }
}
