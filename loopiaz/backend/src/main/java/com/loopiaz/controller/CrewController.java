package com.loopiaz.controller;

import com.loopiaz.model.CrewMember;
import com.loopiaz.model.PlanRequest;
import com.loopiaz.model.StudioProfile;
import com.loopiaz.model.User;
import com.loopiaz.repository.CrewMemberRepository;
import com.loopiaz.repository.PlanRequestRepository;
import com.loopiaz.repository.StudioProfileRepository;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.CatalogCacheService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/crew")
public class CrewController {

    private final CrewMemberRepository crewMemberRepository;
    private final StudioProfileRepository studioProfileRepository;
    private final UserRepository userRepository;
    private final PlanRequestRepository planRequestRepository;
    private final AuthService authService;
    private final CatalogCacheService catalogCacheService;

    public CrewController(
            CrewMemberRepository crewMemberRepository,
            StudioProfileRepository studioProfileRepository,
            UserRepository userRepository,
            PlanRequestRepository planRequestRepository,
            AuthService authService,
            CatalogCacheService catalogCacheService) {
        this.crewMemberRepository = crewMemberRepository;
        this.studioProfileRepository = studioProfileRepository;
        this.userRepository = userRepository;
        this.planRequestRepository = planRequestRepository;
        this.authService = authService;
        this.catalogCacheService = catalogCacheService;
    }

    public static Map<String, Object> toPublicCrewDto(CrewMember m) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", m.getId());
        dto.put("userId", m.getUserId());
        dto.put("name", m.getName() != null ? m.getName() : "");
        dto.put("role", m.getRole() != null ? m.getRole() : "");
        dto.put("department", m.getDepartment() != null ? m.getDepartment() : "");
        dto.put("location", m.getLocation() != null ? m.getLocation() : "");
        dto.put("languages", m.getLanguages() != null ? m.getLanguages() : "");
        dto.put("bio", m.getBio() != null ? m.getBio() : "");
        dto.put("avatarUrl", m.getAvatarUrl() != null ? m.getAvatarUrl() : "");
        dto.put("coverImageUrl", m.getCoverImageUrl() != null ? m.getCoverImageUrl() : "");
        dto.put("registered", m.isRegistered());
        dto.put("rating", m.getRating());
        dto.put("experienceYears", (m.getUserId() == null && m.getExperienceYears() > 0) ? m.getExperienceYears() : null);
        dto.put("ratePerDay", m.getRatePerDay() != null ? m.getRatePerDay() : "");
        dto.put("credits", m.getCredits() != null ? m.getCredits() : "");
        dto.put("portfolioUrl", m.getPortfolioUrl() != null ? m.getPortfolioUrl() : "");
        dto.put("showreelUrl", m.getShowreelUrl() != null ? m.getShowreelUrl() : "");
        dto.put("featured", m.isFeatured());
        return dto;
    }

    @GetMapping
    public ResponseEntity<List<Map<String, Object>>> getCrew(
            @RequestParam(required = false) String department,
            @RequestParam(required = false) String location,
            @RequestParam(required = false) String query,
            @RequestParam(required = false) Long cursor,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        boolean hasFilter = (department != null && !department.isBlank())
                || (location != null && !location.isBlank())
                || (query != null && !query.isBlank());
        int safeSize = Math.min(100, Math.max(1, size != null ? size : 24));
        if (cursor != null) {
            long afterId = Math.max(0L, cursor);
            Pageable keysetPage = PageRequest.of(0, safeSize);
            List<CrewMember> rows = hasFilter
                    ? crewMemberRepository.searchCrewAfterId(department, location, query, afterId, keysetPage)
                    : crewMemberRepository.findByRegisteredTrueAndIdGreaterThanOrderByIdAsc(afterId, keysetPage);
            HttpHeaders headers = new HttpHeaders();
            if (!rows.isEmpty()) {
                headers.add("X-Next-Cursor", String.valueOf(rows.get(rows.size() - 1).getId()));
            }
            headers.add("Access-Control-Expose-Headers", "X-Next-Cursor");
            return ResponseEntity.ok().headers(headers).body(rows.stream().map(CrewController::toPublicCrewDto).toList());
        }
        if (page != null) {
            int safePage = Math.max(0, page);
            Pageable pageable = PageRequest.of(safePage, safeSize);
            Page<CrewMember> paged = hasFilter
                    ? crewMemberRepository.searchCrewPaged(department, location, query, pageable)
                    : crewMemberRepository.findByRegisteredTrue(pageable);
            HttpHeaders headers = new HttpHeaders();
            headers.add("X-Total-Count", String.valueOf(paged.getTotalElements()));
            headers.add("X-Total-Pages", String.valueOf(paged.getTotalPages()));
            headers.add("Access-Control-Expose-Headers", "X-Total-Count, X-Total-Pages");
            return ResponseEntity.ok().headers(headers).body(paged.getContent().stream().map(CrewController::toPublicCrewDto).toList());
        }
        Pageable defaultBound = PageRequest.of(0, 200);
        List<CrewMember> list = hasFilter
                ? crewMemberRepository.searchCrewPaged(department, location, query, defaultBound).getContent()
                : crewMemberRepository.findByRegisteredTrue(defaultBound).getContent();
        Set<Long> priorityUserIds = loadPriorityUserIds();
        List<Map<String, Object>> sorted = list.stream()
                .sorted(Comparator.comparing((CrewMember m) -> m.getUserId() != null && priorityUserIds.contains(m.getUserId())).reversed())
                .map(m -> toPublicCrewDto(m, priorityUserIds))
                .toList();
        return ResponseEntity.ok(sorted);
    }

    private Set<Long> loadPriorityUserIds() {
        Instant now = Instant.now();
        Set<Long> ids = new HashSet<>();
        for (PlanRequest pr : planRequestRepository.findByStatusAndPlanCodeIn("ACTIVE", List.of("CREATOR_PRO", "PRODUCTION_WORKSPACE"))) {
            if (pr.getExpiresAt() == null || pr.getExpiresAt().isAfter(now)) {
                ids.add(pr.getUserId());
            }
        }
        return ids;
    }

    private static Map<String, Object> toPublicCrewDto(CrewMember m, Set<Long> priorityUserIds) {
        Map<String, Object> dto = toPublicCrewDto(m);
        boolean priority = m.getUserId() != null && priorityUserIds.contains(m.getUserId());
        dto.put("priorityInSearch", priority);
        return dto;
    }

    @GetMapping("/featured")
    public ResponseEntity<List<Map<String, Object>>> getFeaturedCrew() {
        return ResponseEntity.ok(catalogCacheService.getFeaturedCrew().stream().map(CrewController::toPublicCrewDto).toList());
    }

    @GetMapping("/{id}")
    @SuppressWarnings("null")
    public ResponseEntity<Map<String, Object>> getCrewById(@PathVariable Long id) {
        return crewMemberRepository.findById(id)
                .filter(CrewMember::isRegistered)
                .map(CrewController::toPublicCrewDto)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> createFreePage(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody CrewMember crewMember,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        // Prevent creating a duplicate free page for an authenticated user who already has one
        Optional<CrewMember> existingCrewOpt = crewMemberRepository.findByUserId(user.getId());
        Optional<StudioProfile> existingProfileOpt = studioProfileRepository.findByUserId(user.getId());
        if ((existingCrewOpt.isPresent() && existingCrewOpt.get().isRegistered())
                || (existingProfileOpt.isPresent() && existingProfileOpt.get().isPublishInDiscover())) {
            return ResponseEntity.status(HttpStatus.CONFLICT).body(Map.of(
                    "success", false,
                    "error", "You already have a Free Page linked to your account. You can edit it anytime in Creator Studio.",
                    "alreadyExists", true,
                    "crewMember", existingCrewOpt.orElse(null)
            ));
        }

        String name = crewMember.getName() != null && !crewMember.getName().isBlank()
                ? crewMember.getName().trim()
                : user.getName();
        String dept = crewMember.getDepartment() != null && !crewMember.getDepartment().isBlank()
                ? crewMember.getDepartment().trim()
                : (user.getDepartment() != null ? user.getDepartment() : "Actor");
        String role = crewMember.getRole() != null && !crewMember.getRole().isBlank()
                ? crewMember.getRole().trim().toUpperCase(Locale.ROOT)
                : dept.toUpperCase(Locale.ROOT);
        String location = crewMember.getLocation() != null ? crewMember.getLocation().trim() : "";
        String languages = crewMember.getLanguages() != null ? crewMember.getLanguages().trim() : "";
        String bio = crewMember.getBio() != null ? crewMember.getBio().trim() : "";
        String phone = crewMember.getPhone() != null && !crewMember.getPhone().isBlank()
                ? crewMember.getPhone().trim()
                : (user.getPhone() != null ? user.getPhone() : "");
        String showreelUrl = crewMember.getShowreelUrl() != null ? crewMember.getShowreelUrl().trim() : "";
        if (!showreelUrl.isEmpty()) {
            String lowerShowreel = showreelUrl.toLowerCase(Locale.ROOT);
            if (!lowerShowreel.startsWith("http://") && !lowerShowreel.startsWith("https://")) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Showreel URL must start with http:// or https://."));
            }
        }
        String avatarUrl = crewMember.getAvatarUrl() != null && !crewMember.getAvatarUrl().isBlank()
                ? crewMember.getAvatarUrl().trim()
                : (user.getAvatarUrl() != null && !user.getAvatarUrl().isBlank()
                    ? user.getAvatarUrl()
                    : "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80");
        if (!avatarUrl.isEmpty()) {
            String lowerAvatar = avatarUrl.toLowerCase(Locale.ROOT);
            if (!lowerAvatar.startsWith("http://") && !lowerAvatar.startsWith("https://") && !lowerAvatar.startsWith("/uploads/")) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Avatar URL must be a valid http(s) URL or uploaded photo path."));
            }
        }

        // Sync StudioProfile (one per userId)
        StudioProfile profile = existingProfileOpt.orElseGet(StudioProfile::new);
        profile.setUserId(user.getId());
        profile.setFullName(name);
        profile.setEmail(user.getEmail()); // Always associate with authenticated user's email
        profile.setPhone(phone);
        if (profile.getPageLink() == null || profile.getPageLink().isBlank()) {
            profile.setPageLink(UUID.randomUUID().toString());
        }
        profile.setLocation(location);
        profile.setLanguages(languages);
        profile.setBio(bio);
        profile.setPrimaryRole(dept);
        profile.setShowreelUrl(showreelUrl);
        profile.setPhotoUrl(avatarUrl);
        profile.setPublishInDiscover(true);
        profile.setAvailableForWork(true);
        if (profile.getSecondaryRolesJson() == null) profile.setSecondaryRolesJson("[]");
        if (profile.getExperiencesJson() == null) profile.setExperiencesJson("[]");
        if (profile.getYoutubeVideosJson() == null) profile.setYoutubeVideosJson("[]");
        profile.setUpdatedAt(Instant.now());

        // Sync User record without creating duplicate user
        user.setName(name);
        if (!phone.isEmpty()) user.setPhone(phone);
        user.setLocation(location);
        user.setLanguages(languages);
        user.setBio(bio);
        user.setRole(dept);
        user.setDepartment(dept);
        user.setAvatarUrl(avatarUrl);
        userRepository.save(user);

        // Upsert single CrewMember linked to user.getId()
        CrewMember target = existingCrewOpt.orElseGet(CrewMember::new);
        target.setUserId(user.getId());
        target.setName(name);
        target.setRole(role);
        target.setDepartment(dept);
        target.setLocation(location);
        target.setLanguages(languages);
        target.setBio(bio);
        target.setEmail(user.getEmail());
        target.setPhone(phone);
        target.setShowreelUrl(showreelUrl);
        target.setPortfolioUrl("/p/" + profile.getPageLink());
        target.setAvatarUrl(avatarUrl);
        target.setRegistered(true);
        CrewMember saved = crewMemberRepository.save(target);

        profile.setCrewMemberId(saved.getId());
        studioProfileRepository.save(profile);
        catalogCacheService.evictCrewAndStats();

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "crewMember", saved,
                "user", authService.toUserDto(user)
        ));
    }
}
