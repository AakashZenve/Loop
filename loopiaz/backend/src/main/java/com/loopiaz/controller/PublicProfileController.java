package com.loopiaz.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.model.CrewMember;
import com.loopiaz.model.FilmCredit;
import com.loopiaz.model.FilmiazProfile;
import com.loopiaz.model.GalleryPhoto;
import com.loopiaz.model.PortfolioItem;
import com.loopiaz.model.StudioProfile;
import com.loopiaz.model.User;
import com.loopiaz.repository.CrewMemberRepository;
import com.loopiaz.repository.FilmCreditRepository;
import com.loopiaz.repository.FilmiazProfileRepository;
import com.loopiaz.repository.GalleryPhotoRepository;
import com.loopiaz.repository.PortfolioItemRepository;
import com.loopiaz.repository.StudioProfileRepository;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.CatalogCacheService;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/profiles")
@SuppressWarnings("null")
public class PublicProfileController {

    private final StudioProfileRepository studioProfileRepository;
    private final CrewMemberRepository crewMemberRepository;
    private final UserRepository userRepository;
    private final GalleryPhotoRepository galleryPhotoRepository;
    private final FilmCreditRepository filmCreditRepository;
    private final PortfolioItemRepository portfolioItemRepository;
    private final FilmiazProfileRepository filmiazProfileRepository;
    private final CatalogCacheService catalogCacheService;
    private final ObjectMapper objectMapper;

    public PublicProfileController(
            StudioProfileRepository studioProfileRepository,
            CrewMemberRepository crewMemberRepository,
            UserRepository userRepository,
            GalleryPhotoRepository galleryPhotoRepository,
            FilmCreditRepository filmCreditRepository,
            PortfolioItemRepository portfolioItemRepository,
            FilmiazProfileRepository filmiazProfileRepository,
            CatalogCacheService catalogCacheService,
            ObjectMapper objectMapper) {
        this.studioProfileRepository = studioProfileRepository;
        this.crewMemberRepository = crewMemberRepository;
        this.userRepository = userRepository;
        this.galleryPhotoRepository = galleryPhotoRepository;
        this.filmCreditRepository = filmCreditRepository;
        this.portfolioItemRepository = portfolioItemRepository;
        this.filmiazProfileRepository = filmiazProfileRepository;
        this.catalogCacheService = catalogCacheService;
        this.objectMapper = objectMapper;
    }

    @GetMapping
    @Transactional
    public ResponseEntity<?> getPublicProfileByQuery(
            @RequestParam(value = "slug", required = false) String slug,
            @RequestParam(value = "name", required = false) String name) {
        String identifier = slug != null && !slug.isBlank() ? slug : name;
        return resolveAndRespond(identifier);
    }

    @GetMapping("/{identifier}")
    @Transactional
    public ResponseEntity<?> getPublicProfileByPath(@PathVariable String identifier) {
        return resolveAndRespond(identifier);
    }

    private ResponseEntity<?> resolveAndRespond(String rawIdentifier) {
        String query = rawIdentifier == null ? "" : rawIdentifier.trim();
        if (query.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Profile name or page link is required."
            ));
        }

        String normalizedTarget = normalizeSlug(query);
        String compactTarget = normalizeCompact(query);

        StudioProfile studio = findStudioProfile(query, normalizedTarget, compactTarget).orElse(null);
        CrewMember crew = findLinkedOrMatchingCrew(studio, query, normalizedTarget, compactTarget).orElse(null);

        if (studio == null && crew != null) {
            if (crew.getUserId() != null) {
                studio = studioProfileRepository.findByUserId(crew.getUserId()).orElse(null);
            }
            if (studio == null) {
                studio = studioProfileRepository.findFirstByCrewMemberId(crew.getId()).orElse(null);
            }
        }

        User user = null;
        if (studio != null && studio.getUserId() != null) {
            user = userRepository.findById(studio.getUserId()).orElse(null);
        } else if (crew != null && crew.getUserId() != null) {
            user = userRepository.findById(crew.getUserId()).orElse(null);
        }

        boolean isPublicCreator = (studio != null && studio.isPublishInDiscover())
                || (crew != null && crew.isRegistered());
        if (isPublicCreator) {
            if (studio != null) {
                studio.setProfileViews(studio.getProfileViews() + 1);
                studioProfileRepository.save(studio);
            }
            Map<String, Object> profileDto = buildCreatorProfileDto(studio, crew, user);
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "profile", profileDto
            ));
        }

        Optional<FilmiazProfile> legendOpt = findFilmiazProfile(query, normalizedTarget, compactTarget);
        if (legendOpt.isPresent()) {
            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "profile", buildLegendProfileDto(legendOpt.get())
            ));
        }

        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of(
                "success", false,
                "error", "Profile not found for: " + query
        ));
    }

    private Optional<StudioProfile> findStudioProfile(String query, String normalizedTarget, String compactTarget) {
        Optional<StudioProfile> byPageLink = studioProfileRepository.findFirstByPageLinkIgnoreCase(query)
                .filter(StudioProfile::isPublishInDiscover);
        if (byPageLink.isPresent()) return byPageLink;

        Optional<StudioProfile> byName = studioProfileRepository.findFirstByFullNameIgnoreCase(query)
                .filter(StudioProfile::isPublishInDiscover);
        if (byName.isPresent()) return byName;

        String spaced = normalizedTarget.replace('-', ' ').trim();
        if (!spaced.isEmpty() || !compactTarget.isEmpty()) {
            List<StudioProfile> matches = studioProfileRepository.findPublishedMatches(
                    query, spaced, compactTarget, PageRequest.of(0, 10));
            for (StudioProfile p : matches) {
                if (matchesSlug(p.getPageLink(), normalizedTarget, compactTarget)
                        || matchesSlug(p.getFullName(), normalizedTarget, compactTarget)) {
                    return Optional.of(p);
                }
            }
        }
        return Optional.empty();
    }

    private Optional<CrewMember> findLinkedOrMatchingCrew(StudioProfile studio, String query, String normalizedTarget, String compactTarget) {
        if (studio != null) {
            if (studio.getCrewMemberId() != null) {
                Optional<CrewMember> byCrewId = crewMemberRepository.findById(studio.getCrewMemberId())
                        .filter(CrewMember::isRegistered);
                if (byCrewId.isPresent()) return byCrewId;
            }
            if (studio.getUserId() != null) {
                Optional<CrewMember> byUserId = crewMemberRepository.findByUserId(studio.getUserId())
                        .filter(CrewMember::isRegistered);
                if (byUserId.isPresent()) return byUserId;
            }
        }

        Optional<CrewMember> byName = crewMemberRepository.findFirstByRegisteredTrueAndNameIgnoreCase(query);
        if (byName.isPresent()) return byName;

        if (query.chars().allMatch(Character::isDigit)) {
            try {
                Optional<CrewMember> byId = crewMemberRepository.findById(Long.parseLong(query))
                        .filter(CrewMember::isRegistered);
                if (byId.isPresent()) return byId;
            } catch (NumberFormatException ignored) {
            }
        }

        String spaced = normalizedTarget.replace('-', ' ').trim();
        if (!spaced.isEmpty() || !compactTarget.isEmpty()) {
            List<CrewMember> matches = crewMemberRepository.findRegisteredMatches(
                    query, spaced, compactTarget, PageRequest.of(0, 10));
            for (CrewMember c : matches) {
                if (matchesSlug(c.getName(), normalizedTarget, compactTarget)) {
                    return Optional.of(c);
                }
            }
        }
        return Optional.empty();
    }

    private Optional<FilmiazProfile> findFilmiazProfile(String query, String normalizedTarget, String compactTarget) {
        Optional<FilmiazProfile> exact = filmiazProfileRepository.findFirstByNameIgnoreCase(query);
        if (exact.isPresent()) return exact;

        if (!normalizedTarget.isEmpty() || !compactTarget.isEmpty()) {
            for (FilmiazProfile f : catalogCacheService.getAllFilmiazProfiles()) {
                if (matchesSlug(f.getName(), normalizedTarget, compactTarget)) {
                    return Optional.of(f);
                }
            }
        }
        return Optional.empty();
    }

    private Map<String, Object> buildCreatorProfileDto(StudioProfile studio, CrewMember crew, User user) {
        Long userId = studio != null ? studio.getUserId()
                : (crew != null && crew.getUserId() != null ? crew.getUserId()
                : (user != null ? user.getId() : null));

        String name = firstNonBlank(
                studio != null ? studio.getFullName() : null,
                crew != null ? crew.getName() : null,
                user != null ? user.getName() : null,
                "Creator"
        );
        String primaryRole = firstNonBlank(
                studio != null ? studio.getPrimaryRole() : null,
                crew != null ? crew.getDepartment() : null,
                crew != null ? crew.getRole() : null,
                user != null ? user.getDepartment() : null,
                user != null ? user.getRole() : null,
                "Creator"
        );
        String role = firstNonBlank(
                crew != null ? crew.getRole() : null,
                primaryRole.toUpperCase(Locale.ROOT)
        );
        String location = firstNonBlank(
                studio != null ? studio.getLocation() : null,
                crew != null ? crew.getLocation() : null,
                user != null ? user.getLocation() : null,
                ""
        );
        String languages = firstNonBlank(
                studio != null ? studio.getLanguages() : null,
                crew != null ? crew.getLanguages() : null,
                user != null ? user.getLanguages() : null,
                ""
        );
        String bio = firstNonBlank(
                studio != null ? studio.getBio() : null,
                crew != null ? crew.getBio() : null,
                user != null ? user.getBio() : null,
                ""
        );
        String avatarUrl = firstNonBlank(
                studio != null ? studio.getPhotoUrl() : null,
                crew != null ? crew.getAvatarUrl() : null,
                user != null ? user.getAvatarUrl() : null,
                ""
        );
        String showreelUrl = firstNonBlank(
                studio != null ? studio.getShowreelUrl() : null,
                crew != null ? crew.getShowreelUrl() : null,
                ""
        );
        String creditsSummary = firstNonBlank(
                studio != null ? studio.getCredits() : null,
                crew != null ? crew.getCredits() : null,
                ""
        );

        List<String> secondaryRoles = studio != null
                ? readJsonList(studio.getSecondaryRolesJson(), new TypeReference<List<String>>() {})
                : Collections.emptyList();
        List<Map<String, Object>> experiences = studio != null
                ? readJsonList(studio.getExperiencesJson(), new TypeReference<List<Map<String, Object>>>() {})
                : Collections.emptyList();
        List<String> youtubeVideos = studio != null
                ? readJsonList(studio.getYoutubeVideosJson(), new TypeReference<List<String>>() {})
                : Collections.emptyList();

        List<Map<String, Object>> gallery = new ArrayList<>();
        List<Map<String, Object>> filmCredits = new ArrayList<>();
        List<Map<String, Object>> portfolioItems = new ArrayList<>();

        if (userId != null) {
            for (GalleryPhoto photo : galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(userId)) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("id", photo.getId());
                item.put("imageUrl", nonNull(photo.getImageUrl()));
                item.put("caption", nonNull(photo.getCaption()));
                item.put("originalFilename", nonNull(photo.getOriginalFilename()));
                item.put("createdAt", photo.getCreatedAt() != null ? photo.getCreatedAt().toString() : null);
                gallery.add(item);
            }
            for (FilmCredit fc : filmCreditRepository.findByUserIdOrderByCreatedAtDesc(userId)) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("id", fc.getId());
                item.put("title", nonNull(fc.getTitle()));
                item.put("format", nonNull(fc.getFormat()));
                item.put("releaseYear", nonNull(fc.getReleaseYear()));
                item.put("role", nonNull(fc.getRole()));
                item.put("watchLink", nonNull(fc.getWatchLink()));
                item.put("notes", nonNull(fc.getNotes()));
                item.put("confirmed", fc.isConfirmed());
                filmCredits.add(item);
            }
            for (PortfolioItem pi : portfolioItemRepository.findByUserIdOrderByCreatedAtDesc(userId)) {
                Map<String, Object> item = new LinkedHashMap<>();
                item.put("id", pi.getId());
                item.put("title", nonNull(pi.getTitle()));
                item.put("description", nonNull(pi.getDescription()));
                item.put("itemType", nonNull(pi.getItemType()));
                item.put("sourceType", nonNull(pi.getSourceType()));
                item.put("fileUrl", nonNull(pi.getFileUrl()));
                item.put("externalUrl", nonNull(pi.getExternalUrl()));
                item.put("originalFilename", nonNull(pi.getOriginalFilename()));
                item.put("mimeType", nonNull(pi.getMimeType()));
                item.put("fileSize", pi.getFileSize());
                item.put("createdAt", pi.getCreatedAt() != null ? pi.getCreatedAt().toString() : null);
                portfolioItems.add(item);
            }
        }

        Map<String, String> socialLinks = new LinkedHashMap<>();
        socialLinks.put("instagram", studio != null ? nonNull(studio.getInstagram()) : "");
        socialLinks.put("facebook", studio != null ? nonNull(studio.getFacebook()) : "");
        socialLinks.put("linkedin", studio != null ? nonNull(studio.getLinkedin()) : "");
        socialLinks.put("youtube", studio != null ? nonNull(studio.getYoutube()) : "");
        socialLinks.put("imdb", studio != null ? nonNull(studio.getImdb()) : "");
        socialLinks.put("website", studio != null ? nonNull(studio.getWebsite()) : "");

        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("profileType", "CREATOR");
        dto.put("crewMemberId", crew != null ? crew.getId() : (studio != null ? studio.getCrewMemberId() : null));
        dto.put("studioProfileId", studio != null ? studio.getId() : null);
        dto.put("userId", userId);
        dto.put("name", name);
        dto.put("role", role);
        dto.put("primaryRole", primaryRole);
        dto.put("department", primaryRole);
        dto.put("secondaryRoles", secondaryRoles);
        dto.put("pageLink", studio != null ? nonNull(studio.getPageLink()) : "");
        dto.put("location", location);
        dto.put("languages", languages);
        dto.put("bio", bio);
        dto.put("avatarUrl", avatarUrl);
        dto.put("coverImageUrl", crew != null ? nonNull(crew.getCoverImageUrl()) : "");
        dto.put("showreelUrl", showreelUrl);
        dto.put("credits", creditsSummary);
        Integer resolvedExperienceYears = (studio == null && crew != null && crew.getExperienceYears() > 0)
                ? crew.getExperienceYears()
                : null;
        dto.put("experienceYears", resolvedExperienceYears);
        dto.put("ratePerDay", crew != null ? nonNull(crew.getRatePerDay()) : "");
        dto.put("rating", crew != null ? crew.getRating() : 5.0);
        dto.put("registered", crew != null ? crew.isRegistered() : (user != null));
        dto.put("featured", crew != null && crew.isFeatured());
        dto.put("availableForWork", studio == null || studio.isAvailableForWork());
        dto.put("publishInDiscover", studio != null && studio.isPublishInDiscover());
        dto.put("experiences", experiences);
        dto.put("youtubeVideos", youtubeVideos);
        dto.put("galleryPhotos", gallery);
        dto.put("galleryCount", gallery.size());
        dto.put("filmCredits", filmCredits);
        dto.put("portfolioItems", portfolioItems);
        dto.put("socialLinks", socialLinks);
        dto.put("updatedAt", studio != null && studio.getUpdatedAt() != null ? studio.getUpdatedAt().toString() : null);
        return dto;
    }

    private Map<String, Object> buildLegendProfileDto(FilmiazProfile legend) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("profileType", "LEGEND");
        dto.put("legendId", legend.getId());
        dto.put("name", nonNull(legend.getName()));
        dto.put("role", nonNull(legend.getRole()));
        dto.put("primaryRole", nonNull(legend.getRole()));
        dto.put("department", nonNull(legend.getRole()));
        dto.put("secondaryRoles", Collections.emptyList());
        dto.put("pageLink", "");
        dto.put("location", "");
        dto.put("languages", "");
        dto.put("bio", nonNull(legend.getBio()));
        dto.put("avatarUrl", nonNull(legend.getImageUrl()));
        dto.put("coverImageUrl", "");
        dto.put("showreelUrl", "");
        dto.put("credits", nonNull(legend.getNotableWorks()));
        dto.put("notableWorks", nonNull(legend.getNotableWorks()));
        dto.put("awards", nonNull(legend.getAwards()));
        dto.put("statusText", "Public profile · Not a registered member");
        dto.put("registered", false);
        dto.put("availableForWork", false);
        dto.put("experiences", Collections.emptyList());
        dto.put("youtubeVideos", Collections.emptyList());
        dto.put("galleryPhotos", Collections.emptyList());
        dto.put("filmCredits", Collections.emptyList());
        dto.put("portfolioItems", Collections.emptyList());
        dto.put("socialLinks", Collections.emptyMap());
        return dto;
    }

    private boolean matchesSlug(String candidate, String normalizedTarget, String compactTarget) {
        if (candidate == null || candidate.isBlank()) return false;
        if (!normalizedTarget.isEmpty() && normalizedTarget.equals(normalizeSlug(candidate))) {
            return true;
        }
        return !compactTarget.isEmpty() && compactTarget.equals(normalizeCompact(candidate));
    }

    private String normalizeSlug(String input) {
        if (input == null) return "";
        return input.trim()
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
    }

    private String normalizeCompact(String input) {
        if (input == null) return "";
        return input.trim()
                .toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "");
    }

    private String nonNull(String s) {
        return s == null ? "" : s;
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank()) {
                return v.trim();
            }
        }
        return "";
    }

    private <T> List<T> readJsonList(String json, TypeReference<List<T>> ref) {
        if (json == null || json.isBlank()) return Collections.emptyList();
        try {
            return objectMapper.readValue(json, ref);
        } catch (Exception e) {
            return Collections.emptyList();
        }
    }
}
