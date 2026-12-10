package com.loopiaz.controller;

import com.loopiaz.config.RequestIpResolver;
import com.loopiaz.model.Application;
import com.loopiaz.model.CastingCall;
import com.loopiaz.model.User;
import com.loopiaz.repository.ApplicationRepository;
import com.loopiaz.repository.CastingCallRepository;
import com.loopiaz.service.AuthService;
import com.loopiaz.service.RateLimiterService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

@RestController
@RequestMapping("/api/casting")
@SuppressWarnings("null")
public class CastingController {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private final CastingCallRepository castingCallRepository;
    private final ApplicationRepository applicationRepository;
    private final AuthService authService;
    private final RateLimiterService rateLimiterService;
    private final RequestIpResolver requestIpResolver;

    public CastingController(
            CastingCallRepository castingCallRepository,
            ApplicationRepository applicationRepository,
            AuthService authService,
            RateLimiterService rateLimiterService,
            RequestIpResolver requestIpResolver) {
        this.castingCallRepository = castingCallRepository;
        this.applicationRepository = applicationRepository;
        this.authService = authService;
        this.rateLimiterService = rateLimiterService;
        this.requestIpResolver = requestIpResolver;
    }

    @GetMapping
    public ResponseEntity<List<CastingCall>> getAllCastingCalls(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestParam(required = false) String department,
            @RequestParam(required = false, defaultValue = "false") boolean includeClosed,
            @RequestParam(required = false, defaultValue = "false") boolean mine,
            HttpServletRequest request) {
        List<CastingCall> list;
        if (mine) {
            User user = authService.authenticate(authHeader, request);
            if (user == null) {
                return ResponseEntity.status(HttpStatus.UNAUTHORIZED).build();
            }
            list = castingCallRepository.findByUserIdOrderByPostedAtDesc(user.getId());
        } else if (includeClosed) {
            list = castingCallRepository.findAllByOrderByPostedAtDesc();
        } else if (department != null && !department.isBlank()) {
            list = castingCallRepository.findByDepartmentIgnoreCaseAndActiveTrue(department.trim());
        } else {
            list = castingCallRepository.findByActiveTrueOrderByPostedAtDesc();
        }
        return ResponseEntity.ok(list);
    }

    @GetMapping("/{id}")
    public ResponseEntity<CastingCall> getCastingCallById(@PathVariable Long id) {
        return castingCallRepository.findById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> createCastingCall(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        String title = truncate(str(payload.get("title")), 200);
        String roleRequired = truncate(str(payload.get("roleRequired")), 200);
        if (title.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Casting notice title is required."));
        }
        if (roleRequired.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Role or craft required is mandatory."));
        }

        CastingCall call = new CastingCall();
        call.setUserId(user.getId());
        call.setTitle(title);
        call.setProjectType(truncate(fallback(str(payload.get("projectType")), "Feature Film"), 200));
        call.setDepartment(truncate(fallback(str(payload.get("department")), "Actor"), 200));
        call.setRoleRequired(roleRequired);
        call.setLocation(truncate(str(payload.get("location")), 200));
        call.setCompensation(truncate(str(payload.get("compensation")), 200));
        call.setDescription(truncate(str(payload.get("description")), 2000));
        call.setRequirements(truncate(str(payload.get("requirements")), 2000));
        call.setDeadline(truncate(str(payload.get("deadline")), 200));
        call.setPostedBy(truncate(fallback(str(payload.get("postedBy")), user.getName()), 200));
        call.setPostedAt(LocalDateTime.now());
        call.setUpdatedAt(LocalDateTime.now());
        call.setClosed(false);
        call.setActive(true);

        call = castingCallRepository.save(call);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "message", "Casting notice published.",
                "castingCall", call
        ));
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> updateCastingCall(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<CastingCall> opt = castingCallRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Casting notice not found."));
        }

        CastingCall call = opt.get();
        if (call.getUserId() == null || !call.getUserId().equals(user.getId())) {
            return authService.forbidden("You can only edit casting notices you created.");
        }

        String title = truncate(str(payload.get("title")), 200);
        String roleRequired = truncate(str(payload.get("roleRequired")), 200);
        if (payload.containsKey("title") && title.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Title cannot be empty."));
        }
        if (payload.containsKey("roleRequired") && roleRequired.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Role required cannot be empty."));
        }

        if (!title.isEmpty()) call.setTitle(title);
        if (!roleRequired.isEmpty()) call.setRoleRequired(roleRequired);
        if (payload.containsKey("projectType")) call.setProjectType(truncate(fallback(str(payload.get("projectType")), "Feature Film"), 200));
        if (payload.containsKey("department")) call.setDepartment(truncate(fallback(str(payload.get("department")), "Actor"), 200));
        if (payload.containsKey("location")) call.setLocation(truncate(str(payload.get("location")), 200));
        if (payload.containsKey("compensation")) call.setCompensation(truncate(str(payload.get("compensation")), 200));
        if (payload.containsKey("description")) call.setDescription(truncate(str(payload.get("description")), 2000));
        if (payload.containsKey("requirements")) call.setRequirements(truncate(str(payload.get("requirements")), 2000));
        if (payload.containsKey("deadline")) call.setDeadline(truncate(str(payload.get("deadline")), 200));
        if (payload.containsKey("postedBy")) call.setPostedBy(truncate(fallback(str(payload.get("postedBy")), user.getName()), 200));
        if (payload.containsKey("closed")) {
            boolean closed = Boolean.parseBoolean(String.valueOf(payload.get("closed")));
            call.setClosed(closed);
        }
        call.setUpdatedAt(LocalDateTime.now());

        call = castingCallRepository.save(call);
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Casting notice updated.",
                "castingCall", call
        ));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deleteCastingCall(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<CastingCall> opt = castingCallRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Casting notice not found."));
        }

        CastingCall call = opt.get();
        if (call.getUserId() == null || !call.getUserId().equals(user.getId())) {
            return authService.forbidden("You can only delete casting notices you created.");
        }

        List<Application> apps = applicationRepository.findByCastingCallIdOrderByAppliedAtDesc(id);
        if (!apps.isEmpty()) {
            applicationRepository.deleteAll(apps);
        }
        castingCallRepository.delete(call);
        return ResponseEntity.ok(Map.of("success", true, "message", "Casting notice deleted."));
    }

    @GetMapping("/{id}/applications")
    public ResponseEntity<?> getApplicationsForNotice(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<CastingCall> opt = castingCallRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Casting notice not found."));
        }
        if (opt.get().getUserId() == null || !opt.get().getUserId().equals(user.getId())) {
            return authService.forbidden("Only the notice owner can view applications.");
        }

        return ResponseEntity.ok(Map.of(
                "success", true,
                "applications", applicationRepository.findByCastingCallIdOrderByAppliedAtDesc(id)
        ));
    }

    @GetMapping("/my-applications")
    public ResponseEntity<?> getMyApplications(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        return ResponseEntity.ok(Map.of(
                "success", true,
                "applications", applicationRepository.findByApplicantUserId(user.getId())
        ));
    }

    @PostMapping("/{id}/applications/{applicationId}/select")
    @Transactional
    public ResponseEntity<?> selectApplicant(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @PathVariable Long applicationId,
            @RequestBody(required = false) Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        Optional<CastingCall> opt = castingCallRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Casting notice not found."));
        }
        CastingCall call = opt.get();
        if (call.getUserId() == null || !call.getUserId().equals(user.getId())) {
            return authService.forbidden("Only the notice owner can select an applicant.");
        }

        List<Application> apps = applicationRepository.findByCastingCallIdOrderByAppliedAtDesc(id);
        Application target = null;
        for (Application app : apps) {
            if (app.getId().equals(applicationId)) {
                target = app;
                break;
            }
        }
        if (target == null) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Application not found for this casting notice."));
        }

        for (Application app : apps) {
            app.setStatus(app.getId().equals(applicationId) ? "SELECTED" : "NOT_SELECTED");
        }
        applicationRepository.saveAll(apps);

        if (payload != null && Boolean.parseBoolean(String.valueOf(payload.get("closeJob")))) {
            call.setClosed(true);
            castingCallRepository.save(call);
        }

        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Applicant selected.",
                "application", target,
                "applications", apps,
                "closed", call.isClosed()
        ));
    }

    @PutMapping("/{id}/applications/{applicationId}/status")
    @Transactional
    public ResponseEntity<?> updateApplicationStatus(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @PathVariable Long applicationId,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }
        Optional<CastingCall> opt = castingCallRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Casting notice not found."));
        }
        if (opt.get().getUserId() == null || !opt.get().getUserId().equals(user.getId())) {
            return authService.forbidden("Only the notice owner can update application status.");
        }
        Optional<Application> appOpt = applicationRepository.findById(applicationId);
        if (appOpt.isEmpty() || !appOpt.get().getCastingCallId().equals(id)) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Application not found for this casting notice."));
        }
        String nextStatus = str(payload.get("status")).toUpperCase(Locale.ROOT);
        if (nextStatus.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Status is required."));
        }
        Application app = appOpt.get();
        app.setStatus(nextStatus);
        applicationRepository.save(app);
        return ResponseEntity.ok(Map.of("success", true, "application", app));
    }

    @PostMapping("/apply")
    @Transactional
    public ResponseEntity<?> applyToCasting(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        String rateKey = user != null
                ? "casting:apply:user:" + user.getId()
                : "casting:apply:ip:" + requestIpResolver.resolveClientIp(request);
        if (!rateLimiterService.tryConsume(rateKey)) {
            return ResponseEntity.status(HttpStatus.TOO_MANY_REQUESTS)
                    .body(Map.of("success", false, "error", "Too many applications submitted in a short window. Please try again shortly."));
        }

        Long castingCallId = null;
        Object rawCallId = payload.get("castingCallId");
        if (rawCallId instanceof Number n) {
            castingCallId = n.longValue();
        } else if (rawCallId != null && !rawCallId.toString().trim().isEmpty()) {
            try { castingCallId = Long.parseLong(rawCallId.toString().trim()); } catch (NumberFormatException ignored) {}
        }
        if (castingCallId == null) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Casting call ID is required."));
        }
        Optional<CastingCall> callOpt = castingCallRepository.findById(castingCallId);
        if (callOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Casting call not found."));
        }
        CastingCall call = callOpt.get();
        if (user != null && call.getUserId() != null && call.getUserId().equals(user.getId())) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("success", false, "error", "You cannot apply to your own casting post."));
        }
        if (call.isClosed()) {
            return ResponseEntity.badRequest()
                    .body(Map.of("success", false, "error", "This casting call is closed."));
        }

        String applicantName = str(payload.get("applicantName"));
        String email = str(payload.get("email")).toLowerCase(Locale.ROOT);
        String phone = truncate(str(payload.get("phone")), 40);
        String portfolioUrl = truncate(str(payload.get("portfolioUrl")), 255);
        String roleAppliedFor = truncate(str(payload.get("roleAppliedFor")), 200);
        String message = truncate(str(payload.get("message")), 2000);

        Application application = new Application();
        application.setCastingCallId(castingCallId);
        if (user != null) {
            application.setApplicantUserId(user.getId());
            if (applicantName.isEmpty()) applicantName = str(user.getName());
            if (email.isEmpty()) email = str(user.getEmail()).toLowerCase(Locale.ROOT);
            if (phone.isEmpty()) phone = truncate(str(user.getPhone()), 40);
        }

        if (applicantName.isEmpty() || applicantName.length() > 120) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Applicant name is required (up to 120 characters)."));
        }
        if (!email.isEmpty() && !EMAIL_PATTERN.matcher(email).matches()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Please enter a valid email address."));
        }
        if (user != null && applicationRepository.existsByCastingCallIdAndApplicantUserId(castingCallId, user.getId())) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("success", false, "error", "You have already applied to this casting call."));
        }
        if (!email.isEmpty() && applicationRepository.existsByCastingCallIdAndEmailIgnoreCase(castingCallId, email)) {
            return ResponseEntity.status(HttpStatus.CONFLICT)
                    .body(Map.of("success", false, "error", "An application with this email has already been submitted."));
        }
        if (!portfolioUrl.isEmpty()) {
            String lower = portfolioUrl.toLowerCase(Locale.ROOT);
            if (!lower.startsWith("http://") && !lower.startsWith("https://")) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Portfolio link must start with http:// or https://."));
            }
        }

        application.setApplicantName(applicantName);
        application.setEmail(email);
        application.setPhone(phone);
        application.setPortfolioUrl(portfolioUrl);
        application.setRoleAppliedFor(roleAppliedFor);
        application.setMessage(message);
        application.setStatus("APPLIED");
        application.setAppliedAt(LocalDateTime.now());
        Application saved = applicationRepository.save(application);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "message", "Application submitted successfully.",
                "application", saved
        ));
    }

    private String str(Object o) {
        return o == null ? "" : o.toString().trim();
    }

    private String truncate(String val, int maxLen) {
        if (val == null) return "";
        return val.length() > maxLen ? val.substring(0, maxLen) : val;
    }

    private String fallback(String value, String def) {
        return value.isEmpty() ? def : value;
    }
}
