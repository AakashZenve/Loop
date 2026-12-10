package com.loopiaz.controller;

import com.loopiaz.model.User;
import com.loopiaz.model.WorkspaceNote;
import com.loopiaz.model.WorkspaceReviewLink;
import com.loopiaz.model.WorkspaceShortlistItem;
import com.loopiaz.model.WorkspaceTeammate;
import com.loopiaz.repository.WorkspaceNoteRepository;
import com.loopiaz.repository.WorkspaceReviewLinkRepository;
import com.loopiaz.repository.WorkspaceShortlistRepository;
import com.loopiaz.repository.WorkspaceTeammateRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.PlanService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;

@RestController
@RequestMapping("/api/workspace")
@SuppressWarnings("null")
public class WorkspaceController {

    private final AuthService authService;
    private final PlanService planService;
    private final WorkspaceShortlistRepository shortlistRepository;
    private final WorkspaceNoteRepository noteRepository;
    private final WorkspaceTeammateRepository teammateRepository;
    private final WorkspaceReviewLinkRepository reviewLinkRepository;

    public WorkspaceController(
            AuthService authService,
            PlanService planService,
            WorkspaceShortlistRepository shortlistRepository,
            WorkspaceNoteRepository noteRepository,
            WorkspaceTeammateRepository teammateRepository,
            WorkspaceReviewLinkRepository reviewLinkRepository) {
        this.authService = authService;
        this.planService = planService;
        this.shortlistRepository = shortlistRepository;
        this.noteRepository = noteRepository;
        this.teammateRepository = teammateRepository;
        this.reviewLinkRepository = reviewLinkRepository;
    }

    @GetMapping("/features")
    @Transactional
    public ResponseEntity<?> getWorkspaceFeatures(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        PlanService.PlanEntitlements entitlements = planService.getEntitlements(user.getId());
        boolean unlocked = entitlements.projectShortlists();
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("success", true);
        out.put("unlocked", unlocked);
        out.put("entitlements", entitlements);
        out.put("shortlists", unlocked ? shortlistRepository.findByOwnerUserIdOrderByCreatedAtDesc(user.getId()) : List.of());
        out.put("notes", unlocked ? noteRepository.findByOwnerUserIdOrderByUpdatedAtDesc(user.getId()) : List.of());
        out.put("teammates", unlocked ? teammateRepository.findByOwnerUserIdOrderByInvitedAtDesc(user.getId()) : List.of());
        out.put("reviewLinks", unlocked ? reviewLinkRepository.findByOwnerUserIdOrderByCreatedAtDesc(user.getId()) : List.of());
        return ResponseEntity.ok(out);
    }

    @PostMapping("/shortlists")
    @Transactional
    public ResponseEntity<?> addShortlist(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) return authService.unauthorized();
        if (!planService.getEntitlements(user.getId()).projectShortlists()) {
            return workspaceUpgradeRequired("Project shortlists require an active Production Workspace plan.");
        }

        String name = str(payload.get("candidateName"));
        if (name.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Candidate name is required."));
        }

        WorkspaceShortlistItem item = new WorkspaceShortlistItem();
        item.setOwnerUserId(user.getId());
        item.setProjectId(parseLong(payload.get("projectId")));
        item.setCrewMemberId(parseLong(payload.get("crewMemberId")));
        item.setCandidateName(name);
        item.setCandidateRole(str(payload.get("candidateRole")));
        item.setStatus(fallback(str(payload.get("status")), "SHORTLISTED"));
        item.setNotes(str(payload.get("notes")));
        item.setCreatedAt(Instant.now());
        item = shortlistRepository.save(item);

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("success", true, "item", item));
    }

    @DeleteMapping("/shortlists/{id}")
    @Transactional
    public ResponseEntity<?> deleteShortlist(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) return authService.unauthorized();
        if (!planService.getEntitlements(user.getId()).projectShortlists()) {
            return workspaceUpgradeRequired("Project shortlists require an active Production Workspace plan.");
        }
        Optional<WorkspaceShortlistItem> opt = shortlistRepository.findById(id);
        if (opt.isEmpty() || !opt.get().getOwnerUserId().equals(user.getId())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("success", false, "error", "Shortlist item not found."));
        }
        shortlistRepository.delete(opt.get());
        return ResponseEntity.ok(Map.of("success", true));
    }

    @PostMapping("/notes")
    @Transactional
    public ResponseEntity<?> createNote(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) return authService.unauthorized();
        if (!planService.getEntitlements(user.getId()).projectNotes()) {
            return workspaceUpgradeRequired("Project notes require an active Production Workspace plan.");
        }

        String title = str(payload.get("title"));
        String content = str(payload.get("content"));
        if (title.isEmpty() || content.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Note title and content are required."));
        }

        WorkspaceNote note = new WorkspaceNote();
        note.setOwnerUserId(user.getId());
        note.setProjectId(parseLong(payload.get("projectId")));
        note.setTitle(title);
        note.setContent(content);
        note.setCreatedAt(Instant.now());
        note.setUpdatedAt(Instant.now());
        note = noteRepository.save(note);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("success", true, "note", note));
    }

    @DeleteMapping("/notes/{id}")
    @Transactional
    public ResponseEntity<?> deleteNote(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) return authService.unauthorized();
        if (!planService.getEntitlements(user.getId()).projectNotes()) {
            return workspaceUpgradeRequired("Project notes require an active Production Workspace plan.");
        }
        Optional<WorkspaceNote> opt = noteRepository.findById(id);
        if (opt.isEmpty() || !opt.get().getOwnerUserId().equals(user.getId())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("success", false, "error", "Note not found."));
        }
        noteRepository.delete(opt.get());
        return ResponseEntity.ok(Map.of("success", true));
    }

    @PostMapping("/teammates")
    @Transactional
    public ResponseEntity<?> inviteTeammate(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) return authService.unauthorized();
        if (!planService.getEntitlements(user.getId()).teamMemberAccess()) {
            return workspaceUpgradeRequired("Team member access requires an active Production Workspace plan.");
        }

        String email = str(payload.get("email")).toLowerCase(Locale.ROOT);
        if (email.isEmpty() || !email.contains("@")) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Valid teammate email is required."));
        }
        if (teammateRepository.findByOwnerUserIdAndEmailIgnoreCase(user.getId(), email).isPresent()) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of("success", false, "error", "Teammate already invited."));
        }

        WorkspaceTeammate tm = new WorkspaceTeammate();
        tm.setOwnerUserId(user.getId());
        tm.setEmail(email);
        tm.setName(str(payload.get("name")));
        tm.setRole(fallback(str(payload.get("role")), "Reviewer"));
        tm.setStatus("INVITED");
        tm.setInviteToken(UUID.randomUUID().toString());
        tm.setInvitedAt(Instant.now());
        tm = teammateRepository.save(tm);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("success", true, "teammate", tm));
    }

    @DeleteMapping("/teammates/{id}")
    @Transactional
    public ResponseEntity<?> removeTeammate(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) return authService.unauthorized();
        if (!planService.getEntitlements(user.getId()).teamMemberAccess()) {
            return workspaceUpgradeRequired("Team member access requires an active Production Workspace plan.");
        }
        Optional<WorkspaceTeammate> opt = teammateRepository.findById(id);
        if (opt.isEmpty() || !opt.get().getOwnerUserId().equals(user.getId())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("success", false, "error", "Teammate not found."));
        }
        teammateRepository.delete(opt.get());
        return ResponseEntity.ok(Map.of("success", true));
    }

    @PostMapping("/review-links")
    @Transactional
    public ResponseEntity<?> createReviewLink(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) return authService.unauthorized();
        if (!planService.getEntitlements(user.getId()).reviewLinks()) {
            return workspaceUpgradeRequired("Review links require an active Production Workspace plan.");
        }

        String title = fallback(str(payload.get("title")), "Production Shortlist Review");
        WorkspaceReviewLink link = new WorkspaceReviewLink();
        link.setOwnerUserId(user.getId());
        link.setProjectId(parseLong(payload.get("projectId")));
        link.setTitle(title);
        link.setToken("rev_" + UUID.randomUUID().toString().replace("-", "").substring(0, 20));
        link.setActive(true);
        link.setExpiresAt(Instant.now().plus(14, ChronoUnit.DAYS));
        link.setCreatedAt(Instant.now());
        link = reviewLinkRepository.save(link);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("success", true, "reviewLink", link));
    }

    @DeleteMapping("/review-links/{id}")
    @Transactional
    public ResponseEntity<?> revokeReviewLink(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) return authService.unauthorized();
        if (!planService.getEntitlements(user.getId()).reviewLinks()) {
            return workspaceUpgradeRequired("Review links require an active Production Workspace plan.");
        }
        Optional<WorkspaceReviewLink> opt = reviewLinkRepository.findById(id);
        if (opt.isEmpty() || !opt.get().getOwnerUserId().equals(user.getId())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("success", false, "error", "Review link not found."));
        }
        reviewLinkRepository.delete(opt.get());
        return ResponseEntity.ok(Map.of("success", true));
    }

    @GetMapping("/review/{token}")
    public ResponseEntity<?> viewPublicReviewLink(@PathVariable String token) {
        Optional<WorkspaceReviewLink> opt = reviewLinkRepository.findByToken(token);
        if (opt.isEmpty() || !opt.get().isActive()
                || (opt.get().getExpiresAt() != null && opt.get().getExpiresAt().isBefore(Instant.now()))) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Review link is invalid or expired."));
        }
        WorkspaceReviewLink link = opt.get();
        List<WorkspaceShortlistItem> items = link.getProjectId() != null
                ? shortlistRepository.findByOwnerUserIdAndProjectIdOrderByCreatedAtDesc(link.getOwnerUserId(), link.getProjectId())
                : shortlistRepository.findByOwnerUserIdOrderByCreatedAtDesc(link.getOwnerUserId());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "title", link.getTitle(),
                "expiresAt", link.getExpiresAt(),
                "shortlists", items
        ));
    }

    private ResponseEntity<Map<String, Object>> workspaceUpgradeRequired(String message) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                "success", false,
                "upgradeRequired", true,
                "requiredPlan", "PRODUCTION_WORKSPACE",
                "error", message
        ));
    }

    private String str(Object o) {
        return o == null ? "" : o.toString().trim();
    }

    private String fallback(String val, String def) {
        return val.isEmpty() ? def : val;
    }

    private Long parseLong(Object o) {
        if (o == null) return null;
        try {
            String s = o.toString().trim();
            return s.isEmpty() ? null : Long.parseLong(s);
        } catch (NumberFormatException ex) {
            return null;
        }
    }
}
