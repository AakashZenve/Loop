package com.loopiaz.service;

import com.loopiaz.model.*;
import com.loopiaz.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Permanently deletes a user account along with all owned profiles, media files,
 * credits, projects, briefs, casting calls, plan requests, sessions, and logs.
 */
@Service
public class AccountDeletionService {

    private final UserRepository userRepository;
    private final UserSessionRepository userSessionRepository;
    private final StudioProfileRepository studioProfileRepository;
    private final CrewMemberRepository crewMemberRepository;
    private final GalleryPhotoRepository galleryPhotoRepository;
    private final PortfolioItemRepository portfolioItemRepository;
    private final FilmCreditRepository filmCreditRepository;
    private final FilmRepository filmRepository;
    private final CollaboratorRepository collaboratorRepository;
    private final ProductionProjectRepository productionProjectRepository;
    private final CrewBriefRepository crewBriefRepository;
    private final CastingCallRepository castingCallRepository;
    private final ApplicationRepository applicationRepository;
    private final PlanRequestRepository planRequestRepository;
    private final SupportTicketRepository supportTicketRepository;
    private final EmailLogRepository emailLogRepository;
    private final PaymentTransactionRepository paymentTransactionRepository;
    private final UserConsentRepository userConsentRepository;
    private final PrivacyRequestRepository privacyRequestRepository;
    private final CrewBriefReplyRepository crewBriefReplyRepository;
    private final AuthService authService;
    private final FileStorageService fileStorageService;
    private final CatalogCacheService catalogCacheService;
    private final SecurityMonitorService securityMonitorService;

    public AccountDeletionService(
            UserRepository userRepository,
            UserSessionRepository userSessionRepository,
            StudioProfileRepository studioProfileRepository,
            CrewMemberRepository crewMemberRepository,
            GalleryPhotoRepository galleryPhotoRepository,
            PortfolioItemRepository portfolioItemRepository,
            FilmCreditRepository filmCreditRepository,
            FilmRepository filmRepository,
            CollaboratorRepository collaboratorRepository,
            ProductionProjectRepository productionProjectRepository,
            CrewBriefRepository crewBriefRepository,
            CastingCallRepository castingCallRepository,
            ApplicationRepository applicationRepository,
            PlanRequestRepository planRequestRepository,
            SupportTicketRepository supportTicketRepository,
            EmailLogRepository emailLogRepository,
            PaymentTransactionRepository paymentTransactionRepository,
            UserConsentRepository userConsentRepository,
            PrivacyRequestRepository privacyRequestRepository,
            CrewBriefReplyRepository crewBriefReplyRepository,
            AuthService authService,
            FileStorageService fileStorageService,
            CatalogCacheService catalogCacheService,
            SecurityMonitorService securityMonitorService) {
        this.userRepository = userRepository;
        this.userSessionRepository = userSessionRepository;
        this.studioProfileRepository = studioProfileRepository;
        this.crewMemberRepository = crewMemberRepository;
        this.galleryPhotoRepository = galleryPhotoRepository;
        this.portfolioItemRepository = portfolioItemRepository;
        this.filmCreditRepository = filmCreditRepository;
        this.filmRepository = filmRepository;
        this.collaboratorRepository = collaboratorRepository;
        this.productionProjectRepository = productionProjectRepository;
        this.crewBriefRepository = crewBriefRepository;
        this.castingCallRepository = castingCallRepository;
        this.applicationRepository = applicationRepository;
        this.planRequestRepository = planRequestRepository;
        this.supportTicketRepository = supportTicketRepository;
        this.emailLogRepository = emailLogRepository;
        this.paymentTransactionRepository = paymentTransactionRepository;
        this.userConsentRepository = userConsentRepository;
        this.privacyRequestRepository = privacyRequestRepository;
        this.crewBriefReplyRepository = crewBriefReplyRepository;
        this.authService = authService;
        this.fileStorageService = fileStorageService;
        this.catalogCacheService = catalogCacheService;
        this.securityMonitorService = securityMonitorService;
    }

    @Transactional
    public void permanentlyDeleteUser(User user, String clientIp) {
        if (user == null || user.getId() == null) {
            return;
        }
        Long userId = Objects.requireNonNull(user.getId());
        String maskedEmail = SecurityMonitorService.maskEmail(user.getEmail());

        // 1. Revoke all active access & refresh sessions (Redis + DB) before deleting records
        authService.revokeAllUserSessions(user);
        userSessionRepository.deleteByUserId(userId);

        // 2. Delete studio profile & user avatar local files
        fileStorageService.deleteLocalFile(user.getAvatarUrl());
        Optional<StudioProfile> profileOpt = studioProfileRepository.findByUserId(userId);
        if (profileOpt.isPresent()) {
            StudioProfile profile = profileOpt.get();
            fileStorageService.deleteLocalFile(profile.getPhotoUrl());
            studioProfileRepository.delete(profile);
        }

        // 3. Delete public crew member listing & linked briefs
        Optional<CrewMember> crewOpt = crewMemberRepository.findByUserId(userId);
        if (crewOpt.isPresent()) {
            CrewMember member = crewOpt.get();
            fileStorageService.deleteLocalFile(member.getAvatarUrl());
            fileStorageService.deleteLocalFile(member.getCoverImageUrl());
            List<CrewBrief> crewBriefs = crewBriefRepository.findByRecipientCrewMemberIdOrderByCreatedAtDesc(member.getId());
            deleteBriefsAndReplies(crewBriefs);
            crewMemberRepository.delete(member);
        }

        // 4. Delete gallery photos & local files
        List<GalleryPhoto> gallery = galleryPhotoRepository.findByUserIdOrderByOrderIndexAscCreatedAtAsc(userId);
        for (GalleryPhoto photo : gallery) {
            fileStorageService.deleteLocalFile(photo.getImageUrl());
        }
        if (!gallery.isEmpty()) {
            galleryPhotoRepository.deleteAll(gallery);
        }

        // 5. Delete portfolio items & local files
        List<PortfolioItem> portfolioItems = portfolioItemRepository.findByUserIdOrderByCreatedAtDesc(userId);
        for (PortfolioItem item : portfolioItems) {
            fileStorageService.deleteLocalFile(item.getFileUrl());
        }
        if (!portfolioItems.isEmpty()) {
            portfolioItemRepository.deleteAll(portfolioItems);
        }

        // 6. Delete film credits and films (plus poster files)
        List<FilmCredit> credits = filmCreditRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (!credits.isEmpty()) {
            filmCreditRepository.deleteAll(credits);
        }
        List<Film> films = filmRepository.findByUserIdOrderByCreatedAtDesc(userId);
        for (Film film : films) {
            fileStorageService.deleteLocalFile(film.getPosterUrl());
        }
        if (!films.isEmpty()) {
            filmRepository.deleteAll(films);
        }

        // 7. Delete owned collaborators and unlink references from other users
        List<Collaborator> ownedCollabs = collaboratorRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (!ownedCollabs.isEmpty()) {
            collaboratorRepository.deleteAll(ownedCollabs);
        }
        List<Collaborator> linkedCollabs = collaboratorRepository.findByLinkedUserId(userId);
        if (!linkedCollabs.isEmpty()) {
            for (Collaborator c : linkedCollabs) {
                c.setLinkedUserId(null);
            }
            collaboratorRepository.saveAll(linkedCollabs);
        }

        // 8. Delete production projects and crew briefs
        List<ProductionProject> projects = productionProjectRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (!projects.isEmpty()) {
            productionProjectRepository.deleteAll(projects);
        }
        List<CrewBrief> sentBriefs = crewBriefRepository.findBySenderUserIdOrderByCreatedAtDesc(userId);
        deleteBriefsAndReplies(sentBriefs);
        List<CrewBrief> receivedBriefs = crewBriefRepository.findByRecipientUserIdOrderByCreatedAtDesc(userId);
        deleteBriefsAndReplies(receivedBriefs);

        // 9. Delete casting calls created by user and applications submitted by or to them
        List<Application> submittedApps = applicationRepository.findByApplicantUserId(userId);
        if (!submittedApps.isEmpty()) {
            applicationRepository.deleteAll(submittedApps);
        }
        List<CastingCall> calls = castingCallRepository.findByUserIdOrderByPostedAtDesc(userId);
        for (CastingCall call : calls) {
            List<Application> callApps = applicationRepository.findByCastingCallIdOrderByAppliedAtDesc(call.getId());
            if (!callApps.isEmpty()) {
                applicationRepository.deleteAll(callApps);
            }
        }
        if (!calls.isEmpty()) {
            castingCallRepository.deleteAll(calls);
        }

        // 10. Delete plan requests, payment transactions, support tickets, and email logs
        List<PlanRequest> plans = planRequestRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (!plans.isEmpty()) {
            planRequestRepository.deleteAll(plans);
        }
        List<PaymentTransaction> txs = paymentTransactionRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (!txs.isEmpty()) {
            paymentTransactionRepository.deleteAll(txs);
        }
        List<SupportTicket> tickets = supportTicketRepository.findByUserIdOrderByCreatedAtDesc(userId);
        for (SupportTicket ticket : tickets) {
            fileStorageService.deleteSupportAttachment(ticket.getAttachmentReference());
        }
        if (!tickets.isEmpty()) {
            supportTicketRepository.deleteAll(tickets);
        }
        List<EmailLog> emailLogs = emailLogRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (!emailLogs.isEmpty()) {
            emailLogRepository.deleteAll(emailLogs);
        }
        List<UserConsent> consents = userConsentRepository.findByUserIdOrderByConsentTimestampDesc(userId);
        if (!consents.isEmpty()) {
            userConsentRepository.deleteAll(consents);
        }
        List<PrivacyRequest> privacyRequests = privacyRequestRepository.findByUserIdOrderByCreatedAtDesc(userId);
        if (!privacyRequests.isEmpty()) {
            privacyRequestRepository.deleteAll(privacyRequests);
        }

        // 11. Delete the user row itself and evict public catalog caches
        userRepository.delete(user);
        catalogCacheService.evictCrewAndStats();

        securityMonitorService.recordEvent(
                "AUTH_ACCOUNT_DELETED",
                "INFO",
                null,
                clientIp,
                maskedEmail,
                "User permanently deleted account and associated data"
        );
    }

    private void deleteBriefsAndReplies(List<CrewBrief> briefs) {
        if (briefs == null || briefs.isEmpty()) {
            return;
        }
        for (CrewBrief brief : briefs) {
            if (brief.getId() != null) {
                crewBriefReplyRepository.deleteByBriefId(brief.getId());
            }
        }
        crewBriefRepository.deleteAll(briefs);
    }
}
