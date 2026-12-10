package com.loopiaz.controller;

import com.loopiaz.model.CrewBrief;
import com.loopiaz.model.CrewBriefReply;
import com.loopiaz.model.CrewMember;
import com.loopiaz.model.ProductionProject;
import com.loopiaz.model.User;
import com.loopiaz.repository.CrewBriefReplyRepository;
import com.loopiaz.repository.CrewBriefRepository;
import com.loopiaz.repository.CrewMemberRepository;
import com.loopiaz.repository.ProductionProjectRepository;
import com.loopiaz.repository.UserRepository;
import com.loopiaz.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api/briefs")
@SuppressWarnings("null")
public class CrewBriefController {

    private static final Set<String> VALID_RECIPIENT_STATUSES = Set.of("SENT", "ACCEPTED", "DECLINED", "ARCHIVED");

    private final CrewBriefRepository crewBriefRepository;
    private final CrewBriefReplyRepository crewBriefReplyRepository;
    private final CrewMemberRepository crewMemberRepository;
    private final ProductionProjectRepository productionProjectRepository;
    private final UserRepository userRepository;
    private final AuthService authService;

    public CrewBriefController(
            CrewBriefRepository crewBriefRepository,
            CrewBriefReplyRepository crewBriefReplyRepository,
            CrewMemberRepository crewMemberRepository,
            ProductionProjectRepository productionProjectRepository,
            UserRepository userRepository,
            AuthService authService) {
        this.crewBriefRepository = crewBriefRepository;
        this.crewBriefReplyRepository = crewBriefReplyRepository;
        this.crewMemberRepository = crewMemberRepository;
        this.productionProjectRepository = productionProjectRepository;
        this.userRepository = userRepository;
        this.authService = authService;
    }

    @GetMapping
    public ResponseEntity<?> getMyBriefs(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        List<CrewBrief> sent = crewBriefRepository.findBySenderUserIdOrderByCreatedAtDesc(user.getId());

        Map<Long, CrewBrief> receivedMap = new LinkedHashMap<>();
        for (CrewBrief b : crewBriefRepository.findByRecipientUserIdOrderByCreatedAtDesc(user.getId())) {
            receivedMap.put(b.getId(), b);
        }
        crewMemberRepository.findByUserId(user.getId()).ifPresent(member -> {
            for (CrewBrief b : crewBriefRepository.findByRecipientCrewMemberIdOrderByCreatedAtDesc(member.getId())) {
                receivedMap.put(b.getId(), b);
            }
        });
        List<CrewBrief> received = new ArrayList<>(receivedMap.values());
        received.sort((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()));

        Set<Long> allBriefIds = new LinkedHashSet<>();
        for (CrewBrief b : sent) allBriefIds.add(b.getId());
        for (CrewBrief b : received) allBriefIds.add(b.getId());

        Map<Long, List<CrewBriefReply>> repliesByBrief = new HashMap<>();
        if (!allBriefIds.isEmpty()) {
            for (CrewBriefReply reply : crewBriefReplyRepository.findByBriefIdInOrderByCreatedAtAsc(allBriefIds)) {
                repliesByBrief.computeIfAbsent(reply.getBriefId(), k -> new ArrayList<>()).add(reply);
            }
        }

        List<Map<String, Object>> sentDtos = sent.stream()
                .map(b -> toBriefDto(b, repliesByBrief.getOrDefault(b.getId(), List.of())))
                .toList();
        List<Map<String, Object>> receivedDtos = received.stream()
                .map(b -> toBriefDto(b, repliesByBrief.getOrDefault(b.getId(), List.of())))
                .toList();

        return ResponseEntity.ok(Map.of(
                "success", true,
                "sent", sentDtos,
                "received", receivedDtos
        ));
    }

    @PostMapping
    @Transactional
    public ResponseEntity<?> sendBrief(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        String projectTitle = str(payload.get("projectTitle") != null ? payload.get("projectTitle") : payload.get("project"));
        if (projectTitle.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Project or production name is required."));
        }

        Long projectId = parseLong(payload.get("projectId"));
        if (projectId != null) {
            Optional<ProductionProject> projOpt = productionProjectRepository.findById(projectId);
            if (projOpt.isEmpty() || !projOpt.get().getUserId().equals(user.getId())) {
                return authService.forbidden("You cannot link a production project you do not own.");
            }
        }

        Long recipientCrewMemberId = parseLong(payload.get("recipientCrewMemberId"));
        Long recipientUserId = parseLong(payload.get("recipientUserId"));
        String recipientName = str(payload.get("recipientName") != null ? payload.get("recipientName") : payload.get("creator"));

        if (recipientCrewMemberId != null) {
            Optional<CrewMember> memberOpt = crewMemberRepository.findById(recipientCrewMemberId);
            if (memberOpt.isPresent()) {
                CrewMember member = memberOpt.get();
                if (recipientName.isEmpty()) {
                    recipientName = member.getName();
                }
                if (recipientUserId == null && member.getUserId() != null) {
                    recipientUserId = member.getUserId();
                }
            }
        }
        String recipientEmail = str(payload.get("recipientEmail")).toLowerCase(Locale.ROOT);
        if (recipientUserId == null && !recipientEmail.isEmpty()) {
            Optional<User> recUser = userRepository.findByEmail(recipientEmail);
            if (recUser.isPresent()) {
                recipientUserId = recUser.get().getId();
                if (recipientName.isEmpty()) {
                    recipientName = recUser.get().getName();
                }
            }
        }
        if (recipientUserId == null && !recipientName.isEmpty()) {
            String targetName = recipientName;
            List<User> matched = userRepository.findAll().stream()
                    .filter(u -> u.getName() != null && u.getName().trim().equalsIgnoreCase(targetName))
                    .limit(2)
                    .toList();
            if (matched.size() == 1) {
                recipientUserId = matched.get(0).getId();
            }
        }
        if (recipientName.isEmpty()) {
            recipientName = "Selected Creator";
        }

        if (recipientUserId != null && recipientUserId.equals(user.getId())) {
            return ResponseEntity.badRequest().body(Map.of("error", "You cannot send a project brief to yourself."));
        }

        CrewBrief brief = new CrewBrief();
        brief.setSenderUserId(user.getId());
        brief.setSenderName(user.getName());
        brief.setRecipientUserId(recipientUserId);
        brief.setRecipientCrewMemberId(recipientCrewMemberId);
        brief.setRecipientName(recipientName);
        brief.setProjectId(projectId);
        brief.setProjectTitle(projectTitle);
        brief.setShootDates(fallback(str(payload.get("shootDates")), "TBD"));
        brief.setLocation(fallback(str(payload.get("location")), "Pan-India"));
        brief.setCompensation(fallback(str(payload.get("compensation")), "Negotiable"));
        brief.setDepartment(fallback(str(payload.get("department")), "Actor"));
        brief.setDetails(str(payload.get("details")));
        brief.setStatus("SENT");
        brief.setCreatedAt(Instant.now());
        brief.setUpdatedAt(Instant.now());

        brief = crewBriefRepository.save(brief);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "message", "Brief sent successfully.",
                "brief", toBriefDto(brief, List.of())
        ));
    }

    @PutMapping("/{id}")
    @Transactional
    public ResponseEntity<?> updateBrief(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<CrewBrief> opt = crewBriefRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Crew brief not found."));
        }

        CrewBrief brief = opt.get();
        boolean isSender = brief.getSenderUserId().equals(user.getId());
        boolean isRecipient = isBriefRecipient(brief, user);

        if (!isSender && !isRecipient) {
            return authService.forbidden("You do not have permission to update this crew brief.");
        }

        if (isSender) {
            String projectTitle = str(payload.get("projectTitle") != null ? payload.get("projectTitle") : payload.get("project"));
            if ((payload.containsKey("projectTitle") || payload.containsKey("project")) && projectTitle.isEmpty()) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Project title cannot be empty."));
            }
            if (!projectTitle.isEmpty()) brief.setProjectTitle(projectTitle);
            if (payload.containsKey("shootDates")) brief.setShootDates(fallback(str(payload.get("shootDates")), "TBD"));
            if (payload.containsKey("location")) brief.setLocation(fallback(str(payload.get("location")), "Pan-India"));
            if (payload.containsKey("compensation")) brief.setCompensation(fallback(str(payload.get("compensation")), "Negotiable"));
            if (payload.containsKey("department")) brief.setDepartment(fallback(str(payload.get("department")), "Actor"));
            if (payload.containsKey("details")) brief.setDetails(str(payload.get("details")));
            if (payload.containsKey("recipientName") || payload.containsKey("creator")) {
                String rec = str(payload.get("recipientName") != null ? payload.get("recipientName") : payload.get("creator"));
                if (!rec.isEmpty()) brief.setRecipientName(rec);
            }
        }

        if (payload.containsKey("status")) {
            String nextStatus = str(payload.get("status")).toUpperCase(Locale.ROOT);
            if (!VALID_RECIPIENT_STATUSES.contains(nextStatus)) {
                return ResponseEntity.badRequest().body(Map.of("success", false, "error", "Invalid brief status."));
            }
            if (("ACCEPTED".equals(nextStatus) || "DECLINED".equals(nextStatus)) && !isRecipient) {
                return authService.forbidden("Only the brief recipient can accept or decline a brief.");
            }
            if (!isRecipient && !isSender) {
                return authService.forbidden("Only participants can change brief status.");
            }
            brief.setStatus(nextStatus);
        }

        brief.setUpdatedAt(Instant.now());
        brief = crewBriefRepository.save(brief);
        List<CrewBriefReply> replies = crewBriefReplyRepository.findByBriefIdOrderByCreatedAtAsc(brief.getId());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "message", "Crew brief updated.",
                "brief", toBriefDto(brief, replies)
        ));
    }

    @PostMapping("/{id}/replies")
    @Transactional
    public ResponseEntity<?> postReply(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<CrewBrief> opt = crewBriefRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Crew brief not found."));
        }

        CrewBrief brief = opt.get();
        boolean isSender = brief.getSenderUserId().equals(user.getId());
        boolean isRecipient = isBriefRecipient(brief, user);
        if (!isSender && !isRecipient) {
            return authService.forbidden("Only conversation participants can send replies.");
        }

        if (!"ACCEPTED".equalsIgnoreCase(brief.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Replies can only be sent after the brief has been accepted."));
        }

        String message = str(payload != null ? payload.get("message") : null);
        if (message.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Reply message cannot be empty."));
        }
        if (message.length() > 4000) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Reply message must not exceed 4000 characters."));
        }

        Instant now = Instant.now();
        CrewBriefReply reply = new CrewBriefReply();
        reply.setBriefId(brief.getId());
        reply.setSenderUserId(user.getId());
        reply.setSenderName(user.getName() != null && !user.getName().isBlank() ? user.getName() : "Member");
        reply.setMessage(message);
        reply.setCreatedAt(now);
        reply = crewBriefReplyRepository.save(reply);

        brief.setUpdatedAt(now);
        brief = crewBriefRepository.save(brief);

        List<CrewBriefReply> allReplies = crewBriefReplyRepository.findByBriefIdOrderByCreatedAtAsc(brief.getId());
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "success", true,
                "reply", toReplyDto(reply),
                "brief", toBriefDto(brief, allReplies)
        ));
    }

    @PutMapping("/{id}/replies/{replyId}")
    @Transactional
    public ResponseEntity<?> editReply(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @PathVariable Long replyId,
            @RequestBody Map<String, Object> payload,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<CrewBrief> briefOpt = crewBriefRepository.findById(id);
        if (briefOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Crew brief not found."));
        }
        CrewBrief brief = briefOpt.get();
        if (!"ACCEPTED".equalsIgnoreCase(brief.getStatus())) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Messages can only be edited in accepted brief conversations."));
        }

        Optional<CrewBriefReply> replyOpt = crewBriefReplyRepository.findById(replyId);
        if (replyOpt.isEmpty() || !Objects.equals(replyOpt.get().getBriefId(), brief.getId())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Reply message not found."));
        }
        CrewBriefReply reply = replyOpt.get();

        if (!Objects.equals(reply.getSenderUserId(), user.getId())) {
            return authService.forbidden("You can only edit your own messages.");
        }
        if (reply.isDeleted()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Deleted messages cannot be edited."));
        }

        String message = str(payload != null ? payload.get("message") : null);
        if (message.isEmpty()) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Reply message cannot be empty."));
        }
        if (message.length() > 4000) {
            return ResponseEntity.badRequest().body(Map.of(
                    "success", false,
                    "error", "Reply message must not exceed 4000 characters."));
        }

        Instant now = Instant.now();
        reply.setMessage(message);
        reply.setUpdatedAt(now);
        reply = crewBriefReplyRepository.save(reply);

        brief.setUpdatedAt(now);
        brief = crewBriefRepository.save(brief);

        List<CrewBriefReply> allReplies = crewBriefReplyRepository.findByBriefIdOrderByCreatedAtAsc(brief.getId());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "reply", toReplyDto(reply),
                "brief", toBriefDto(brief, allReplies)
        ));
    }

    @DeleteMapping("/{id}/replies/{replyId}")
    @Transactional
    public ResponseEntity<?> deleteReply(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            @PathVariable Long replyId,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<CrewBrief> briefOpt = crewBriefRepository.findById(id);
        if (briefOpt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Crew brief not found."));
        }
        CrewBrief brief = briefOpt.get();

        Optional<CrewBriefReply> replyOpt = crewBriefReplyRepository.findById(replyId);
        if (replyOpt.isEmpty() || !Objects.equals(replyOpt.get().getBriefId(), brief.getId())) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Reply message not found."));
        }
        CrewBriefReply reply = replyOpt.get();

        if (!Objects.equals(reply.getSenderUserId(), user.getId())) {
            return authService.forbidden("You can only delete your own messages.");
        }

        Instant now = Instant.now();
        if (!reply.isDeleted()) {
            reply.setDeleted(true);
            reply.setDeletedAt(now);
            reply.setMessage("");
            reply = crewBriefReplyRepository.save(reply);

            brief.setUpdatedAt(now);
            brief = crewBriefRepository.save(brief);
        }

        List<CrewBriefReply> allReplies = crewBriefReplyRepository.findByBriefIdOrderByCreatedAtAsc(brief.getId());
        return ResponseEntity.ok(Map.of(
                "success", true,
                "reply", toReplyDto(reply),
                "brief", toBriefDto(brief, allReplies)
        ));
    }

    @DeleteMapping("/{id}")
    @Transactional
    public ResponseEntity<?> deleteBrief(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @PathVariable Long id,
            HttpServletRequest request) {
        User user = authService.authenticate(authHeader, request);
        if (user == null) {
            return authService.unauthorized();
        }

        Optional<CrewBrief> opt = crewBriefRepository.findById(id);
        if (opt.isEmpty()) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND)
                    .body(Map.of("success", false, "error", "Crew brief not found."));
        }

        CrewBrief brief = opt.get();
        if (!brief.getSenderUserId().equals(user.getId())) {
            return authService.forbidden("Only the sender can delete this crew brief.");
        }

        crewBriefReplyRepository.deleteByBriefId(brief.getId());
        crewBriefRepository.delete(brief);
        return ResponseEntity.ok(Map.of("success", true, "message", "Crew brief deleted."));
    }

    private Map<String, Object> toBriefDto(CrewBrief brief, List<CrewBriefReply> replies) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", brief.getId());
        dto.put("senderUserId", brief.getSenderUserId());
        dto.put("senderName", brief.getSenderName());
        dto.put("recipientUserId", brief.getRecipientUserId());
        dto.put("recipientCrewMemberId", brief.getRecipientCrewMemberId());
        dto.put("recipientName", brief.getRecipientName());
        dto.put("projectId", brief.getProjectId());
        dto.put("projectTitle", brief.getProjectTitle());
        dto.put("shootDates", brief.getShootDates());
        dto.put("location", brief.getLocation());
        dto.put("compensation", brief.getCompensation());
        dto.put("department", brief.getDepartment());
        dto.put("details", brief.getDetails());
        dto.put("status", brief.getStatus());
        dto.put("createdAt", brief.getCreatedAt());
        dto.put("updatedAt", brief.getUpdatedAt());
        dto.put("replies", (replies != null ? replies : List.<CrewBriefReply>of())
                .stream()
                .map(this::toReplyDto)
                .toList());
        return dto;
    }

    private Map<String, Object> toReplyDto(CrewBriefReply r) {
        Map<String, Object> dto = new LinkedHashMap<>();
        dto.put("id", r.getId());
        dto.put("briefId", r.getBriefId());
        dto.put("senderUserId", r.getSenderUserId());
        dto.put("senderName", r.getSenderName());
        dto.put("message", r.isDeleted() ? "" : r.getMessage());
        dto.put("createdAt", r.getCreatedAt());
        dto.put("updatedAt", r.getUpdatedAt());
        dto.put("edited", r.getUpdatedAt() != null && !r.isDeleted());
        dto.put("deleted", r.isDeleted());
        dto.put("deletedAt", r.getDeletedAt());
        return dto;
    }

    private boolean isBriefRecipient(CrewBrief brief, User user) {
        if (brief.getRecipientUserId() != null && brief.getRecipientUserId().equals(user.getId())) {
            return true;
        }
        if (brief.getRecipientCrewMemberId() != null) {
            Optional<CrewMember> cm = crewMemberRepository.findByUserId(user.getId());
            if (cm.isPresent() && cm.get().getId().equals(brief.getRecipientCrewMemberId())) {
                return true;
            }
        }
        return false;
    }

    private String str(Object o) {
        return o == null ? "" : o.toString().trim();
    }

    private String fallback(String val, String def) {
        return val.isEmpty() ? def : val;
    }

    private Long parseLong(Object o) {
        if (o instanceof Number n) return n.longValue();
        if (o != null && !o.toString().trim().isEmpty()) {
            try { return Long.parseLong(o.toString().trim()); } catch (NumberFormatException ignored) {}
        }
        return null;
    }
}
