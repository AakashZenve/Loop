package com.loopiaz.controller;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.loopiaz.model.CrewMember;
import com.loopiaz.model.GalleryPhoto;
import com.loopiaz.model.StudioProfile;
import com.loopiaz.model.User;
import com.loopiaz.repository.CrewBriefRepository;
import com.loopiaz.repository.CrewMemberRepository;
import com.loopiaz.repository.GalleryPhotoRepository;
import com.loopiaz.repository.StudioProfileRepository;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.FileStorageService;
import com.loopiaz.service.PlanService;
import com.loopiaz.service.TwilioOtpService;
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
import java.util.*;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/studio")
@SuppressWarnings("null")
public class StudioController {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final Pattern PHONE_PATTERN = Pattern.compile("^[+]?[0-9\\s\\-().]{7,20}$");
    private static final Pattern SLUG_PATTERN = Pattern.compile("^[a-zA-Z0-9_-]{2,120}$");

    private final StudioProfileRepository studioProfileRepository;
    private final UserRepository userRepository;
    private final CrewMemberRepository crewMemberRepository;
    private final GalleryPhotoRepository galleryPhotoRepository;
    private final CrewBriefRepository crewBriefRepository;
    private final PlanService planService;
    private final FileStorageService fileStorageService;
    private final AuthService authService;
    private final TwilioOtpService twilioOtpService;
    private final ObjectMapper objectMapper;

    public StudioController(
            StudioProfileRepository studioProfileRepository,
            UserRepository userRepository,
            CrewMemberRepository crewMemberRepository,
            GalleryPhotoRepository galleryPhotoRepository,
            CrewBriefRepository crewBriefRepository,
            PlanService planService,
            FileStorageService fileStorageService,
            AuthService authService,
            TwilioOtpService twilioOtpService,
            ObjectMapper objectMapper) {
        this.studioProfileRepository = studioProfileRepository;
        this.userRepository = userRepository;
        this.crewMemberRepository = crewMemberRepository;
        this.galleryPhotoRepository = galleryPhotoRepository;
        this.crewBriefRepository = crewBriefRepository;
        this.planService = planService;
        this.fileStorageService = fileStorageService;
        this.authService = authService;
        this.twilioOtpService = twilioOtpService;
        this.objectMapper = objectMapper;
    }

    @GetMapping("/profile")
    @Transactional
    public ResponseEntity<?> getProfile(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        StudioProfile profile = getOrCreateProfile(user);
        List<GalleryPhoto> gallery = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());
        if (profile.getGalleryCount() != gallery.size()) {
            profile.setGalleryCount(gallery.size());
            studioProfileRepository.save(profile);
        }

        PlanService.PlanEntitlements entitlements = planService.getEntitlements(user.getId());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "profile", toProfileDto(profile, gallery),
                "user", authService.toUserDto(user),
                "galleryLimit", entitlements.galleryPhotoLimit(),
                "entitlements", entitlements
        ));
    }

    @GetMapping("/analytics")
    @Transactional
    public ResponseEntity<?> getAnalytics(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        PlanService.PlanEntitlements entitlements = planService.getEntitlements(user.getId());
        if (!entitlements.analyticsDashboard()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                    "success", false,
                    "upgradeRequired", true,
                    "requiredPlan", "CREATOR_PRO",
                    "error", "Analytics dashboard requires Creator Pro or Production Workspace."
            ));
        }

        StudioProfile profile = getOrCreateProfile(user);
        int galleryCount = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId()).size();
        int briefsReceived = crewBriefRepository.findByRecipientUserIdOrderByCreatedAtDesc(user.getId()).size();
        int briefsSent = crewBriefRepository.findBySenderUserIdOrderByCreatedAtDesc(user.getId()).size();

        Map<String, Object> analytics = new LinkedHashMap<>();
        analytics.put("profileViews", profile.getProfileViews());
        analytics.put("briefsReceived", briefsReceived);
        analytics.put("briefsSent", briefsSent);
        analytics.put("galleryCount", galleryCount);
        analytics.put("galleryLimit", entitlements.galleryPhotoLimit());
        analytics.put("priorityInSearch", entitlements.priorityInSearch());
        analytics.put("customProfileLink", entitlements.customProfileLink());
        analytics.put("publishedInDiscover", profile.isPublishInDiscover());
        analytics.put("pageLink", profile.getPageLink());

        return ResponseEntity.ok(Map.of(
                "success", true,
                "analytics", analytics,
                "entitlements", entitlements
        ));
    }

    @PutMapping("/profile")
    @Transactional
    public ResponseEntity<?> updateProfile(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        String fullName = trimOrEmpty(payload.get("fullName"));
        String email = trimOrEmpty(payload.get("email")).toLowerCase(Locale.ROOT);
        String phone = trimOrEmpty(payload.get("phone"));
        String pageLink = trimOrEmpty(payload.get("pageLink"));
        String location = trimOrEmpty(payload.get("location"));
        String languages = trimOrEmpty(payload.get("languages"));
        String photoUrl = trimOrEmpty(payload.get("photoUrl"));
        String showreelUrl = trimOrEmpty(payload.get("showreelUrl"));
        String primaryRole = trimOrEmpty(payload.get("primaryRole"));
        String bio = trimOrEmpty(payload.get("bio") != null ? payload.get("bio") : payload.get("aboutYou"));
        String credits = trimOrEmpty(payload.get("credits"));
        String instagram = trimOrEmpty(payload.get("instagram"));
        String facebook = trimOrEmpty(payload.get("facebook"));
        String linkedin = trimOrEmpty(payload.get("linkedin"));
        String youtube = trimOrEmpty(payload.get("youtube"));
        String imdb = trimOrEmpty(payload.get("imdb"));
        String website = trimOrEmpty(payload.get("website"));

        Map<String, String> fieldErrors = new LinkedHashMap<>();

        if (fullName.length() < 2 || fullName.length() > 100) {
            fieldErrors.put("fullName", "Full name must be between 2 and 100 characters.");
        }
        if (email.isEmpty() || !EMAIL_PATTERN.matcher(email).matches()) {
            fieldErrors.put("email", "Please enter a valid email address.");
        } else {
            Optional<User> owner = userRepository.findByEmail(email);
            if (owner.isPresent() && !owner.get().getId().equals(user.getId())) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of("success", false, "error", "That email address is already registered to another account."));
            }
        }

        if (!phone.isEmpty() && !PHONE_PATTERN.matcher(phone).matches()) {
            fieldErrors.put("phone", "Please enter a valid phone number (7-20 digits).");
        } else if (!phone.isEmpty()) {
            try {
                String normalizedCandidate = twilioOtpService.normalizePhoneNumber(phone, null);
                String digits = normalizedCandidate.replaceAll("[^0-9]", "");
                String last10 = digits.length() >= 10 ? digits.substring(digits.length() - 10) : digits;
                for (User existingOwner : userRepository.findPhoneCandidates(normalizedCandidate, last10, PageRequest.of(0, 10))) {
                    if (!existingOwner.getId().equals(user.getId())) {
                        return ResponseEntity.status(HttpStatus.CONFLICT)
                                .body(Map.of("success", false, "error", "That phone number is already registered to another account."));
                    }
                }
            } catch (IllegalArgumentException ignored) {
            }
        }
        if (!pageLink.isEmpty() && !SLUG_PATTERN.matcher(pageLink).matches()) {
            fieldErrors.put("pageLink", "Page link may only contain letters, numbers, hyphens, and underscores.");
        }
        if (bio.length() > 2000) {
            fieldErrors.put("bio", "Bio must be 2000 characters or fewer.");
        }
        if (credits.length() > 2000) {
            fieldErrors.put("credits", "Credits must be 2000 characters or fewer.");
        }
        if (!photoUrl.isEmpty()) {
            String photoError = validatePhotoRefError(photoUrl);
            if (photoError != null) {
                fieldErrors.put("photoUrl", photoError);
            }
        }
        validateOptionalWebUrl(showreelUrl, "showreelUrl", "Showreel URL", fieldErrors);
        validateOptionalWebUrl(instagram, "instagram", "Instagram URL", fieldErrors);
        validateOptionalWebUrl(facebook, "facebook", "Facebook URL", fieldErrors);
        validateOptionalWebUrl(linkedin, "linkedin", "LinkedIn URL", fieldErrors);
        validateOptionalWebUrl(youtube, "youtube", "YouTube URL", fieldErrors);
        validateOptionalWebUrl(imdb, "imdb", "IMDb URL", fieldErrors);
        validateOptionalWebUrl(website, "website", "Website URL", fieldErrors);

        if (!fieldErrors.isEmpty()) {
            String firstError = fieldErrors.values().iterator().next();
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", firstError,
                    "fieldErrors", fieldErrors
            ));
        }

        StudioProfile profile = getOrCreateProfile(user);

        String previousPhoto = profile.getPhotoUrl();
        if (previousPhoto != null && !previousPhoto.equals(photoUrl) && previousPhoto.startsWith("/uploads/profile-photos/")) {
            fileStorageService.deleteLocalProfilePhoto(previousPhoto);
        }

        if (primaryRole.isEmpty()) {
            primaryRole = "Actor";
        }
        if (pageLink.isEmpty()) {
            pageLink = profile.getPageLink() != null && !profile.getPageLink().isEmpty()
                    ? profile.getPageLink()
                    : UUID.randomUUID().toString();
        } else {
            String currentLink = profile.getPageLink() != null ? profile.getPageLink() : "";
            if (!pageLink.equals(currentLink)) {
                PlanService.PlanEntitlements entitlements = planService.getEntitlements(user.getId());
                if (!entitlements.customProfileLink()) {
                    return ResponseEntity.status(HttpStatus.FORBIDDEN).body(Map.of(
                            "success", false,
                            "upgradeRequired", true,
                            "requiredPlan", "CREATOR_PRO",
                            "error", "Custom profile links require Creator Pro or Production Workspace."
                    ));
                }
            }
        }

        List<String> secondaryRoles = parseStringList(payload.get("secondaryRoles"));
        List<Map<String, Object>> experiences = parseExperiences(payload.get("experiences"));
        List<String> youtubeVideos = parseStringList(payload.get("youtubeVideos")).stream()
                .filter(v -> {
                    String lower = v.toLowerCase(Locale.ROOT);
                    return lower.startsWith("http://") || lower.startsWith("https://");
                })
                .limit(10)
                .toList();

        List<GalleryPhoto> gallery = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());
        int galleryCount = gallery.size();

        boolean availableForWork = parseBool(payload.get("availableForWork"), true);
        boolean publishInDiscover = parseBool(payload.get("publishInDiscover"), false);
        boolean confirmedAge = parseBool(payload.get("confirmedAge"), false);

        profile.setFullName(fullName);
        profile.setEmail(email);
        profile.setPhone(phone);
        profile.setPageLink(pageLink);
        profile.setLocation(location);
        profile.setLanguages(languages);
        profile.setPhotoUrl(photoUrl);
        profile.setShowreelUrl(showreelUrl);
        profile.setPrimaryRole(primaryRole);
        profile.setSecondaryRolesJson(writeJson(secondaryRoles));
        profile.setBio(bio);
        profile.setCredits(credits);
        profile.setExperiencesJson(writeJson(experiences));
        profile.setYoutubeVideosJson(writeJson(youtubeVideos));
        profile.setGalleryCount(galleryCount);
        profile.setInstagram(instagram);
        profile.setFacebook(facebook);
        profile.setLinkedin(linkedin);
        profile.setYoutube(youtube);
        profile.setImdb(imdb);
        profile.setWebsite(website);
        profile.setAvailableForWork(availableForWork);
        profile.setPublishInDiscover(publishInDiscover);
        profile.setConfirmedAge(confirmedAge);
        profile.setUpdatedAt(Instant.now());

        user.setName(fullName);
        // Only update login email if unchanged or verified with currentPassword; StudioProfile.email holds public contact email
        String currentPassword = trimOrEmpty(payload.get("currentPassword"));
        if (!email.equalsIgnoreCase(user.getEmail())) {
            if (!currentPassword.isEmpty() && authService.verifyAndUpgradePassword(currentPassword, user)) {
                user.setEmail(email);
                authService.revokeAllUserSessions(user);
            }
        }
        // Only bind User.phone for OTP login if user had no login phone yet (or matches existing)
        if (!phone.isEmpty() && (user.getPhone() == null || user.getPhone().isBlank())) {
            try {
                user.setPhone(twilioOtpService.normalizePhoneNumber(phone, null));
            } catch (IllegalArgumentException ignored) {
            }
        }
        user.setBio(bio);
        user.setLocation(location);
        user.setLanguages(languages);
        user.setRole(primaryRole);
        user.setDepartment(primaryRole);
        user.setAvatarUrl(photoUrl);
        userRepository.save(user);

        CrewMember crewMember = upsertLinkedCrewMember(user, profile);
        if (crewMember != null) {
            profile.setCrewMemberId(crewMember.getId());
        }

        studioProfileRepository.save(profile);

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("success", true);
        response.put("message", "Profile saved successfully.");
        response.put("profile", toProfileDto(profile, gallery));
        response.put("user", authService.toUserDto(user));
        response.put("galleryLimit", resolveGalleryLimit(user.getId()));
        if (crewMember != null) {
            response.put("crewMember", crewMember);
        }
        return ResponseEntity.ok(response);
    }

    @PostMapping(value = "/profile/photo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<?> uploadProfilePhoto(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam("file") MultipartFile file,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        try {
            String newPhotoUrl = fileStorageService.storeProfilePhoto(file, user.getId());

            StudioProfile profile = getOrCreateProfile(user);
            String previousPhoto = profile.getPhotoUrl();
            if (previousPhoto != null && !previousPhoto.equals(newPhotoUrl)) {
                fileStorageService.deleteLocalProfilePhoto(previousPhoto);
            }

            profile.setPhotoUrl(newPhotoUrl);
            profile.setUpdatedAt(Instant.now());
            studioProfileRepository.save(profile);

            user.setAvatarUrl(newPhotoUrl);
            userRepository.save(user);

            crewMemberRepository.findByUserId(user.getId()).ifPresent(member -> {
                member.setAvatarUrl(newPhotoUrl);
                crewMemberRepository.save(member);
            });

            List<GalleryPhoto> gallery = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());

            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "photoUrl", newPhotoUrl,
                    "profile", toProfileDto(profile, gallery),
                    "user", authService.toUserDto(user)
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        } catch (IOException ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("success", false, "error", "Could not store uploaded image on server."));
        }
    }

    @PostMapping("/profile/photo/url")
    @Transactional
    public ResponseEntity<?> uploadProfilePhotoFromUrl(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> body,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        String rawUrl = body != null ? body.get("url") : null;
        try {
            FileStorageService.StoredImageResult stored = fileStorageService.storeProfilePhotoFromUrl(rawUrl, user.getId());
            String newPhotoUrl = stored.url();

            StudioProfile profile = getOrCreateProfile(user);
            String previousPhoto = profile.getPhotoUrl();
            if (previousPhoto != null && !previousPhoto.equals(newPhotoUrl)) {
                fileStorageService.deleteLocalProfilePhoto(previousPhoto);
            }

            profile.setPhotoUrl(newPhotoUrl);
            profile.setUpdatedAt(Instant.now());
            studioProfileRepository.save(profile);

            user.setAvatarUrl(newPhotoUrl);
            userRepository.save(user);

            crewMemberRepository.findByUserId(user.getId()).ifPresent(member -> {
                member.setAvatarUrl(newPhotoUrl);
                crewMemberRepository.save(member);
            });

            List<GalleryPhoto> gallery = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());

            return ResponseEntity.ok(Map.of(
                    "success", true,
                    "photoUrl", newPhotoUrl,
                    "profile", toProfileDto(profile, gallery),
                    "user", authService.toUserDto(user)
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        } catch (IOException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("success", false, "error", "Could not download image from the provided URL."));
        }
    }

    @DeleteMapping("/profile/photo")
    @Transactional
    public ResponseEntity<?> deleteProfilePhoto(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        StudioProfile profile = getOrCreateProfile(user);
        fileStorageService.deleteLocalProfilePhoto(profile.getPhotoUrl());
        fileStorageService.deleteLocalProfilePhoto(user.getAvatarUrl());

        profile.setPhotoUrl("");
        profile.setUpdatedAt(Instant.now());
        studioProfileRepository.save(profile);

        user.setAvatarUrl("");
        userRepository.save(user);

        crewMemberRepository.findByUserId(user.getId()).ifPresent(member -> {
            member.setAvatarUrl("");
            crewMemberRepository.save(member);
        });

        List<GalleryPhoto> gallery = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());

        return ResponseEntity.ok(Map.of(
                "success", true,
                "photoUrl", "",
                "profile", toProfileDto(profile, gallery),
                "user", authService.toUserDto(user)
        ));
    }

    // ==================== GALLERY PHOTOS (Up to 5 on Free Page, 50 Pro, 250 Workspace) ====================

    @GetMapping("/gallery")
    public ResponseEntity<?> getGalleryPhotos(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        List<GalleryPhoto> photos = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());
        int limit = resolveGalleryLimit(user.getId());

        return ResponseEntity.ok(Map.of(
                "success", true,
                "photos", photos,
                "count", photos.size(),
                "limit", limit
        ));
    }

    @PostMapping(value = "/gallery", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @Transactional
    public ResponseEntity<?> uploadGalleryPhoto(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "caption", required = false) String caption,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        int limit = resolveGalleryLimit(user.getId());
        long existingCount = galleryPhotoRepository.countByUserId(user.getId());
        if (existingCount >= limit) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Gallery photo limit reached (" + limit + " photos for your current plan). Remove a photo or upgrade your plan."
            ));
        }

        try {
            String imageUrl = fileStorageService.storeGalleryPhoto(file, user.getId());

            GalleryPhoto photo = new GalleryPhoto();
            photo.setUserId(user.getId());
            photo.setImageUrl(imageUrl);
            photo.setCaption(caption != null ? caption.trim() : "");
            photo.setOriginalFilename(file.getOriginalFilename() != null ? file.getOriginalFilename() : "photo");
            photo.setFileSize(file.getSize());
            photo.setOrderIndex((int) existingCount + 1);
            photo.setSourceType("DEVICE");
            photo.setMimeType(file.getContentType() != null ? file.getContentType() : "image/jpeg");
            photo.setCreatedAt(Instant.now());
            photo = galleryPhotoRepository.save(photo);

            StudioProfile profile = getOrCreateProfile(user);
            List<GalleryPhoto> allPhotos = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());
            profile.setGalleryCount(allPhotos.size());
            profile.setUpdatedAt(Instant.now());
            studioProfileRepository.save(profile);

            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                    "success", true,
                    "message", "Photo uploaded to your gallery.",
                    "photo", photo,
                    "photos", allPhotos,
                    "count", allPhotos.size(),
                    "limit", limit
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        } catch (IOException ex) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                    .body(Map.of("success", false, "error", "Could not store uploaded gallery photo."));
        }
    }

    @PostMapping("/gallery/url")
    @Transactional
    public ResponseEntity<?> uploadGalleryPhotoFromUrl(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> body,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        int limit = resolveGalleryLimit(user.getId());
        long existingCount = galleryPhotoRepository.countByUserId(user.getId());
        if (existingCount >= limit) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Gallery photo limit reached (" + limit + " photos for your current plan). Remove a photo or upgrade your plan."
            ));
        }

        String rawUrl = body != null ? body.get("url") : null;
        String caption = body != null ? body.get("caption") : null;
        String trimmedUrl = rawUrl != null ? rawUrl.trim() : "";

        List<GalleryPhoto> currentPhotos = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());
        boolean duplicate = currentPhotos.stream()
                .anyMatch(p -> p.getSourceUrl() != null && p.getSourceUrl().equalsIgnoreCase(trimmedUrl));
        if (duplicate) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "This image URL is already in your gallery."
            ));
        }

        try {
            FileStorageService.StoredImageResult stored = fileStorageService.storeGalleryPhotoFromUrl(trimmedUrl, user.getId());

            GalleryPhoto photo = new GalleryPhoto();
            photo.setUserId(user.getId());
            photo.setImageUrl(stored.url());
            photo.setCaption(caption != null ? caption.trim() : "");
            photo.setOriginalFilename(stored.originalFilename());
            photo.setFileSize(stored.fileSize());
            photo.setOrderIndex((int) existingCount + 1);
            photo.setSourceType("EXTERNAL_URL");
            photo.setSourceUrl(trimmedUrl.length() > 512 ? trimmedUrl.substring(0, 512) : trimmedUrl);
            photo.setMimeType(stored.mimeType());
            photo.setCreatedAt(Instant.now());
            photo = galleryPhotoRepository.save(photo);

            StudioProfile profile = getOrCreateProfile(user);
            List<GalleryPhoto> allPhotos = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());
            profile.setGalleryCount(allPhotos.size());
            profile.setUpdatedAt(Instant.now());
            studioProfileRepository.save(profile);

            return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                    "success", true,
                    "message", "Image imported and added to your gallery.",
                    "photo", photo,
                    "photos", allPhotos,
                    "count", allPhotos.size(),
                    "limit", limit
            ));
        } catch (IllegalArgumentException ex) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", ex.getMessage()));
        } catch (IOException ex) {
            return ResponseEntity.status(HttpStatus.BAD_GATEWAY)
                    .body(Map.of("success", false, "error", "Could not download image from the provided URL."));
        }
    }

    @PutMapping("/gallery/reorder")
    @Transactional
    public ResponseEntity<?> reorderGalleryPhotos(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, List<Long>> body,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        List<Long> orderedIds = body != null ? body.get("orderedIds") : null;
        if (orderedIds == null || orderedIds.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "orderedIds list is required."));
        }

        List<GalleryPhoto> userPhotos = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());
        Map<Long, GalleryPhoto> byId = new java.util.HashMap<>();
        for (GalleryPhoto p : userPhotos) {
            byId.put(p.getId(), p);
        }

        int index = 1;
        for (Long id : orderedIds) {
            GalleryPhoto p = byId.remove(id);
            if (p != null) {
                p.setOrderIndex(index++);
                galleryPhotoRepository.save(p);
            }
        }
        for (GalleryPhoto remaining : byId.values()) {
            remaining.setOrderIndex(index++);
            galleryPhotoRepository.save(remaining);
        }

        List<GalleryPhoto> updated = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "photos", updated,
                "count", updated.size(),
                "limit", resolveGalleryLimit(user.getId())
        ));
    }

    @DeleteMapping("/gallery/{photoId}")
    @Transactional
    public ResponseEntity<?> deleteGalleryPhoto(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long photoId,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<GalleryPhoto> photoOpt = galleryPhotoRepository.findById(photoId);
        if (photoOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Gallery photo not found."));
        }

        GalleryPhoto photo = photoOpt.get();
        if (!photo.getUserId().equals(user.getId())) {
            return authService.forbidden("You cannot delete another user's gallery photo.");
        }

        fileStorageService.deleteLocalFile(photo.getImageUrl());
        galleryPhotoRepository.delete(photo);

        StudioProfile profile = getOrCreateProfile(user);
        List<GalleryPhoto> remaining = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(user.getId());
        profile.setGalleryCount(remaining.size());
        profile.setUpdatedAt(Instant.now());
        studioProfileRepository.save(profile);

        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Gallery photo removed.",
                "photos", remaining,
                "count", remaining.size(),
                "limit", resolveGalleryLimit(user.getId())
        ));
    }

    private int resolveGalleryLimit(Long userId) {
        return planService.getEntitlements(userId).galleryPhotoLimit();
    }

    private StudioProfile getOrCreateProfile(User user) {
        return studioProfileRepository.findByUserId(user.getId()).orElseGet(() -> {
            StudioProfile p = new StudioProfile();
            p.setUserId(user.getId());
            p.setFullName(user.getName() != null ? user.getName() : "");
            p.setEmail(user.getEmail() != null ? user.getEmail() : "");
            p.setPhone(user.getPhone() != null ? user.getPhone() : "");
            p.setPageLink(UUID.randomUUID().toString());
            p.setLocation(user.getLocation() != null ? user.getLocation() : "");
            p.setLanguages(user.getLanguages() != null ? user.getLanguages() : "");
            p.setPhotoUrl(user.getAvatarUrl() != null ? user.getAvatarUrl() : "");
            p.setPrimaryRole(user.getRole() != null && !user.getRole().isBlank() ? user.getRole() : "Actor");
            p.setBio(user.getBio() != null ? user.getBio() : "");
            p.setCredits("");
            p.setSecondaryRolesJson("[]");
            p.setExperiencesJson("[]");
            p.setYoutubeVideosJson("[]");
            p.setAvailableForWork(true);
            p.setPublishInDiscover(false);
            p.setConfirmedAge(false);
            p.setUpdatedAt(Instant.now());
            return studioProfileRepository.save(p);
        });
    }

    private CrewMember upsertLinkedCrewMember(User user, StudioProfile profile) {
        Optional<CrewMember> existingOpt = crewMemberRepository.findByUserId(user.getId());
        if (!profile.isPublishInDiscover() && existingOpt.isEmpty()) {
            return null;
        }

        CrewMember member = existingOpt.orElseGet(() -> {
            CrewMember created = new CrewMember();
            created.setExperienceYears(0);
            return created;
        });
        member.setUserId(user.getId());
        member.setName(profile.getFullName());
        member.setRole(profile.getPrimaryRole() != null && !profile.getPrimaryRole().isBlank()
                ? profile.getPrimaryRole().toUpperCase(Locale.ROOT)
                : "CREATOR");
        member.setDepartment(profile.getPrimaryRole());
        member.setLocation(profile.getLocation());
        member.setLanguages(profile.getLanguages());
        member.setBio(profile.getBio());
        member.setCredits(profile.getCredits());
        member.setEmail(profile.getEmail());
        member.setPhone(profile.getPhone());
        member.setShowreelUrl(profile.getShowreelUrl());
        member.setPortfolioUrl("/p/" + profile.getPageLink());
        member.setAvatarUrl(profile.getPhotoUrl() != null ? profile.getPhotoUrl() : "");
        member.setRegistered(profile.isPublishInDiscover());
        return crewMemberRepository.save(member);
    }

    private Map<String, Object> toProfileDto(StudioProfile p, List<GalleryPhoto> gallery) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", p.getId());
        dto.put("userId", p.getUserId());
        dto.put("fullName", nonNull(p.getFullName()));
        dto.put("email", nonNull(p.getEmail()));
        dto.put("phone", nonNull(p.getPhone()));
        dto.put("pageLink", nonNull(p.getPageLink()));
        dto.put("location", nonNull(p.getLocation()));
        dto.put("languages", nonNull(p.getLanguages()));
        dto.put("photoUrl", nonNull(p.getPhotoUrl()));
        dto.put("showreelUrl", nonNull(p.getShowreelUrl()));
        dto.put("primaryRole", p.getPrimaryRole() != null && !p.getPrimaryRole().isBlank() ? p.getPrimaryRole() : "Actor");
        dto.put("secondaryRoles", readJsonList(p.getSecondaryRolesJson(), new TypeReference<List<String>>() {}));
        dto.put("bio", nonNull(p.getBio()));
        dto.put("aboutYou", nonNull(p.getBio()));
        dto.put("credits", nonNull(p.getCredits()));
        dto.put("experiences", readJsonList(p.getExperiencesJson(), new TypeReference<List<Map<String, Object>>>() {}));
        dto.put("youtubeVideos", readJsonList(p.getYoutubeVideosJson(), new TypeReference<List<String>>() {}));
        dto.put("galleryCount", gallery != null ? gallery.size() : p.getGalleryCount());
        dto.put("galleryPhotos", gallery != null ? gallery : Collections.emptyList());
        dto.put("instagram", nonNull(p.getInstagram()));
        dto.put("facebook", nonNull(p.getFacebook()));
        dto.put("linkedin", nonNull(p.getLinkedin()));
        dto.put("youtube", nonNull(p.getYoutube()));
        dto.put("imdb", nonNull(p.getImdb()));
        dto.put("website", nonNull(p.getWebsite()));
        dto.put("availableForWork", p.isAvailableForWork());
        dto.put("publishInDiscover", p.isPublishInDiscover());
        dto.put("confirmedAge", p.isConfirmedAge());
        dto.put("crewMemberId", p.getCrewMemberId());
        dto.put("updatedAt", p.getUpdatedAt() != null ? p.getUpdatedAt().toString() : null);
        return dto;
    }

    private void validateOptionalWebUrl(String value, String field, String label, Map<String, String> errors) {
        if (value.isEmpty()) return;
        String lower = value.toLowerCase(Locale.ROOT);
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
            errors.put(field, label + " must start with http:// or https://.");
        }
    }

    private String validatePhotoRefError(String value) {
        if (value == null || value.isBlank()) return null;
        if (value.length() > 255) {
            return "Photo URL must be 255 characters or fewer.";
        }
        String lower = value.toLowerCase(Locale.ROOT);
        if (lower.startsWith("/uploads/")) {
            return null;
        }
        if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
            return "Photo URL must start with http://, https://, or be an uploaded photo path.";
        }
        try {
            java.net.URI uri = java.net.URI.create(value);
            String host = uri.getHost() != null ? uri.getHost().toLowerCase(Locale.ROOT) : "";
            String path = uri.getPath() != null ? uri.getPath().toLowerCase(Locale.ROOT) : "";
            if (host.isEmpty()) {
                return "Please enter a valid image URL.";
            }
            boolean isGoogleSearchOrRedirect = (host.contains("google.") && (path.startsWith("/imgres") || path.startsWith("/search") || path.startsWith("/url") || path.startsWith("/sorry")))
                    || host.equals("images.app.goo.gl")
                    || host.equals("goo.gl")
                    || (host.equals("drive.google.com") && path.contains("/file/"))
                    || host.equals("photos.google.com");
            if (isGoogleSearchOrRedirect) {
                return "Google Images search or sharing links are not direct image URLs. Please copy the direct image address (JPG, JPEG, PNG, or WebP).";
            }
            int lastSlash = path.lastIndexOf('/');
            String lastSegment = lastSlash >= 0 ? path.substring(lastSlash + 1) : path;
            int dotIdx = lastSegment.lastIndexOf('.');
            if (dotIdx >= 0) {
                String ext = lastSegment.substring(dotIdx + 1);
                if (!Set.of("jpg", "jpeg", "png", "webp").contains(ext)) {
                    return "Only JPG, JPEG, PNG, and WebP image formats are supported.";
                }
            }
            return null;
        } catch (Exception ex) {
            return "Please enter a valid image URL.";
        }
    }

    private String trimOrEmpty(Object obj) {
        return obj == null ? "" : obj.toString().trim();
    }

    private String nonNull(String s) {
        return s == null ? "" : s;
    }

    private boolean parseBool(Object obj, boolean fallback) {
        if (obj instanceof Boolean b) return b;
        if (obj != null) return Boolean.parseBoolean(obj.toString());
        return fallback;
    }

    private List<String> parseStringList(Object obj) {
        if (!(obj instanceof Collection<?> col)) return Collections.emptyList();
        List<String> out = new ArrayList<>();
        for (Object item : col) {
            if (item != null && !item.toString().trim().isEmpty()) {
                out.add(item.toString().trim());
            }
        }
        return out;
    }

    private List<Map<String, Object>> parseExperiences(Object obj) {
        if (!(obj instanceof Collection<?> col)) return Collections.emptyList();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object item : col) {
            if (item instanceof Map<?, ?> map) {
                String title = trimOrEmpty(map.get("title"));
                String role = trimOrEmpty(map.get("role"));
                String year = trimOrEmpty(map.get("year"));
                String watchLink = trimOrEmpty(map.get("watchLink"));
                if (!watchLink.isEmpty()) {
                    String lowerWatch = watchLink.toLowerCase(Locale.ROOT);
                    if (!lowerWatch.startsWith("http://") && !lowerWatch.startsWith("https://")) {
                        watchLink = "";
                    }
                }
                // Skip completely blank experience placeholders unless user entered something
                if (title.isEmpty() && role.isEmpty() && year.isEmpty() && watchLink.isEmpty()) {
                    continue;
                }
                Map<String, Object> clean = new LinkedHashMap<>();
                clean.put("id", map.get("id") != null ? map.get("id") : System.currentTimeMillis());
                clean.put("title", title);
                clean.put("format", trimOrEmpty(map.get("format")).isEmpty() ? "Feature film" : trimOrEmpty(map.get("format")));
                clean.put("role", role);
                clean.put("year", year);
                clean.put("watchLink", watchLink);
                out.add(clean);
            }
        }
        return out;
    }

    private String writeJson(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            return "[]";
        }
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
