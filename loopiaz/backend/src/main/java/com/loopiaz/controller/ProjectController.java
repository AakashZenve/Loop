package com.loopiaz.controller;

import com.loopiaz.model.ProductionProject;
import com.loopiaz.model.User;
import com.loopiaz.repository.ProductionProjectRepository;
import com.loopiaz.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@RestController
@RequestMapping("/api/projects")
@SuppressWarnings("null")
public class ProjectController {

    private static final Set<String> VALID_STATUSES = Set.of("Draft", "Crew search", "In production", "Completed");

    private final ProductionProjectRepository projectRepository;
    private final AuthService authService;

    public ProjectController(ProductionProjectRepository projectRepository, AuthService authService) {
        this.projectRepository = projectRepository;
        this.authService = authService;
    }

    @GetMapping
    public ResponseEntity<?> getMyProjects(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        List<ProductionProject> projects = projectRepository.findByUserIdOrderByCreatedAtDesc(user.getId());
        return ResponseEntity.ok(Map.of("success", true, "projects", projects));
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> createProject(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        String title = str(payload.get("title"));
        if (title.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Project title is required."));
        }

        String status = str(payload.get("status"));
        if (!status.isEmpty() && !VALID_STATUSES.contains(status)) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Invalid project status."));
        }

        ProductionProject project = new ProductionProject();
        project.setUserId(user.getId());
        project.setTitle(title);
        project.setFormat(fallback(str(payload.get("format")), "Feature film"));
        project.setStatus(fallback(status, "Draft"));
        project.setLogline(str(payload.get("logline")));
        project.setLocation(str(payload.get("location")));
        project.setTargetStartDate(str(payload.get("targetStartDate")));
        project.setCreatedAt(Instant.now());
        project.setUpdatedAt(Instant.now());

        project = projectRepository.save(project);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "message", "Project created.",
                "project", project
        ));
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> updateProject(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<ProductionProject> opt = projectRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Project not found."));
        }

        ProductionProject project = opt.get();
        if (!project.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot edit another user's project.");
        }

        String title = str(payload.get("title"));
        if (payload.containsKey("title") && title.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Project title cannot be empty."));
        }

        String status = str(payload.get("status"));
        if (!status.isEmpty() && !VALID_STATUSES.contains(status)) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Invalid project status."));
        }

        if (!title.isEmpty()) project.setTitle(title);
        if (payload.containsKey("format")) project.setFormat(fallback(str(payload.get("format")), "Feature film"));
        if (!status.isEmpty()) project.setStatus(status);
        if (payload.containsKey("logline")) project.setLogline(str(payload.get("logline")));
        if (payload.containsKey("location")) project.setLocation(str(payload.get("location")));
        if (payload.containsKey("targetStartDate")) project.setTargetStartDate(str(payload.get("targetStartDate")));
        project.setUpdatedAt(Instant.now());

        project = projectRepository.save(project);
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Project updated.",
                "project", project
        ));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deleteProject(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<ProductionProject> opt = projectRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Project not found."));
        }

        ProductionProject project = opt.get();
        if (!project.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot delete another user's project.");
        }

        projectRepository.delete(project);
        return ResponseEntity.ok(Map.of("success", true, "message", "Project deleted."));
    }

    private String str(Object o) {
        return o == null ? "" : o.toString().trim();
    }

    private String fallback(String val, String def) {
        return val.isEmpty() ? def : val;
    }
}
