package sa.cx.athar.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.dto.BankTransferPaymentDTO;
import sa.cx.athar.dto.BankTransferRequestDTO;
import sa.cx.athar.dto.CESScoreDTO;
import sa.cx.athar.dto.CreateMemberServiceRequest;
import sa.cx.athar.dto.CreateMentorshipRequest;
import sa.cx.athar.dto.MemberDashboardDTO;
import sa.cx.athar.dto.MemberProfileDTO;
import sa.cx.athar.dto.MemberServiceDTO;
import sa.cx.athar.dto.MemberServiceRequestDTO;
import sa.cx.athar.dto.MemberTicketDTO;
import sa.cx.athar.dto.MentorshipBookingDTO;
import sa.cx.athar.dto.PartnerOfferDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.dto.TicketMessageDTO;
import sa.cx.athar.dto.UpdateMentorshipStatusRequest;
import sa.cx.athar.dto.UpgradeOptionDTO;
import sa.cx.athar.dto.UpgradeRequestDTO;
import sa.cx.athar.model.Activity;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MemberProfile;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.model.SupportTicketMessage;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.CESEvaluationRepository;
import sa.cx.athar.repository.MemberProfileRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.PartnerOfferRepository;
import sa.cx.athar.repository.PaymentRepository;
import sa.cx.athar.repository.ReferralRedemptionRepository;
import sa.cx.athar.repository.SupportTicketMessageRepository;
import sa.cx.athar.repository.SupportTicketRepository;
import sa.cx.athar.service.CesService;
import sa.cx.athar.service.KpiService;
import sa.cx.athar.service.MemberServiceMarketplaceService;
import sa.cx.athar.service.MembershipService;
import sa.cx.athar.service.MentorshipService;
import sa.cx.athar.service.NoteRedactor;

import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Objects;
import java.util.UUID;

/** Self-service: every endpoint is scoped to the signed-in principal (no member id in the URL). */
@RestController
@RequestMapping("/api/member")
@RequiredArgsConstructor
public class MemberController {

    private final MemberRepository members;
    private final MemberProfileRepository profiles;
    private final MembershipTierRepository tiers;
    private final PartnerOfferRepository offers;
    private final PaymentRepository payments;
    private final ActivityAttendanceRepository attendance;
    private final CESEvaluationRepository cesEvaluations;
    private final MembershipService membership;
    private final CesService ces;
    private final SupportTicketRepository tickets;
    private final SupportTicketMessageRepository ticketMessages;
    private final KpiService kpis;
    private final MemberServiceMarketplaceService marketplace;
    private final MentorshipService mentorshipService;
    private final ReferralRedemptionRepository referralRedemptions;

    @GetMapping("/me")
    @Transactional(readOnly = true)
    public MemberDashboardDTO dashboard(Authentication auth) {
        Member m = current(auth);
        UUID memberId = m.getId();
        long eventsAttended = attendance.countByMemberIdAndActivityType(memberId, Activity.Type.EVENT);
        long workshopsAttended = attendance.countByMemberIdAndActivityType(memberId, Activity.Type.WORKSHOP);
        long volunteerCount = attendance.countByMemberIdAndActivityType(memberId, Activity.Type.VOLUNTEER);
        long cesResponses = cesEvaluations.countByMemberId(memberId);
        String pendingBankRef = payments
                .findFirstByMemberIdAndPaymentMethodAndStatusOrderByCreatedAtDesc(
                        memberId, Payment.PaymentMethod.BANK_TRANSFER, Payment.Status.INITIATED)
                .map(Payment::getBankTransferReference)
                .orElse(null);
        List<UpgradeOptionDTO> upgradeOptions = computeUpgradeOptions(m);
        long referredCount = referralRedemptions.countByReferrerIdAndPointsAwardedGreaterThan(memberId, 0);
        int referralPointsEarned = referralRedemptions.sumPointsAwardedByReferrerId(memberId);
        return MemberDashboardDTO.of(
                m, eventsAttended, workshopsAttended, volunteerCount, cesResponses,
                pendingBankRef, upgradeOptions, referredCount, referralPointsEarned);
    }

    private List<UpgradeOptionDTO> computeUpgradeOptions(Member m) {
        if (m.getStatus() != Member.Status.ACTIVE || m.getAccountType() != Member.AccountType.INDIVIDUAL) {
            return List.of();
        }
        int currentFee = m.getTier().getAnnualFeeHalalas();
        return tiers.findByStatusAndVisibilityOrderByAnnualFeeHalalas(
                        MembershipTier.Status.PUBLISHED, MembershipTier.Visibility.PUBLIC)
                .stream()
                .filter(t -> t.getAudience() == Member.AccountType.INDIVIDUAL && t.getAnnualFeeHalalas() > currentFee)
                .map(t -> new UpgradeOptionDTO(
                        t.getCode(),
                        t.getNameAr(),
                        t.getAnnualFeeHalalas(),
                        t.getAnnualFeeHalalas() - currentFee,
                        "AMBASSADOR".equalsIgnoreCase(t.getCode())))
                .toList();
    }

    @GetMapping("/profile")
    @Transactional(readOnly = true)
    public MemberProfileDTO profile(Authentication auth) {
        return profiles.findById(current(auth).getId())
                .map(MemberProfileDTO::of)
                .orElseGet(MemberProfileDTO::empty);
    }

    @PutMapping("/profile")
    @Transactional
    public MemberProfileDTO updateProfile(Authentication auth, @Valid @RequestBody MemberProfileDTO req) {
        Member m = current(auth);
        MemberProfile p = profiles.findById(m.getId()).orElseGet(() -> {
            MemberProfile created = new MemberProfile();
            created.setMemberId(m.getId());
            return created;
        });
        p.setBioAr(req.bioAr() == null || req.bioAr().isBlank() ? null : req.bioAr().strip());
        String[] cleaned = req.specialties() == null
                ? new String[0]
                : req.specialties().stream()
                        .filter(Objects::nonNull)
                        .map(String::strip)
                        .filter(s -> !s.isEmpty())
                        .distinct()
                        .toArray(String[]::new);
        p.setSpecialties(cleaned);
        p.setShowInDirectory(req.showInDirectory());
        p.setSpeakerAvailable(req.speakerAvailable());
        p.setUpdatedAt(Instant.now());
        return MemberProfileDTO.of(profiles.save(p));
    }

    @PostMapping("/ces")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void ces(Authentication auth, @Valid @RequestBody CESScoreDTO dto) {
        ces.submit(current(auth).getId(), dto);
    }

    @PostMapping("/renew")
    public PaymentCheckoutDTO renew(Authentication auth) {
        return membership.startRenewal(current(auth).getId());
    }

    @PostMapping("/upgrade")
    public PaymentCheckoutDTO upgrade(Authentication auth, @Valid @RequestBody UpgradeRequestDTO req) {
        return membership.startUpgrade(current(auth).getId(), req);
    }

    @PostMapping("/payments/bank-transfer")
    @ResponseStatus(HttpStatus.CREATED)
    public BankTransferPaymentDTO submitBankTransfer(Authentication auth,
                                                     @Valid @RequestBody BankTransferRequestDTO req) {
        return membership.submitBankTransfer(current(auth).getId(), req);
    }

    @GetMapping("/offers")
    @Transactional(readOnly = true)
    public List<PartnerOfferDTO> partnerOffers() {
        return offers.findByActiveTrueOrderByCreatedAtDesc().stream()
                .map(PartnerOfferDTO::of).toList();
    }

    private static final int MAX_WELCOME_CARD_BYTES = 2 * 1024 * 1024;
    private static final int MAX_WELCOME_CARD_DIM = 4096;
    private static final byte[] PNG_MAGIC = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};

    /** Saves the browser-rendered welcome card PNG on confirmation so Buffer can fetch it via an unguessable URL. */
    @PostMapping(value = "/welcome-card", consumes = org.springframework.http.MediaType.IMAGE_PNG_VALUE)
    @Transactional
    public java.util.Map<String, String> saveWelcomeCard(Authentication auth, @RequestBody byte[] png) {
        validatePngImage(png);
        Member m = current(auth);
        UUID token = UUID.randomUUID();
        m.setWelcomeCardToken(token);
        m.setWelcomeCardPng(png);
        members.save(m);
        return java.util.Map.of("imageUrl", "/api/public/welcome-cards/" + token + ".png");
    }

    private static void validatePngImage(byte[] png) {
        if (png == null || png.length < PNG_MAGIC.length || png.length > MAX_WELCOME_CARD_BYTES) {
            throw new IllegalArgumentException("Welcome card PNG must be between 8 bytes and 2 MB");
        }
        for (int i = 0; i < PNG_MAGIC.length; i++) {
            if (png[i] != PNG_MAGIC[i]) {
                throw new IllegalArgumentException("Invalid PNG image");
            }
        }
        javax.imageio.ImageIO.setUseCache(false);
        try (javax.imageio.stream.ImageInputStream iis =
                     javax.imageio.ImageIO.createImageInputStream(new java.io.ByteArrayInputStream(png))) {
            var readers = javax.imageio.ImageIO.getImageReadersByFormatName("png");
            if (iis == null || !readers.hasNext()) {
                throw new IllegalArgumentException("Invalid PNG image");
            }
            javax.imageio.ImageReader reader = readers.next();
            try {
                reader.setInput(iis, true, true);
                int width = reader.getWidth(0);
                int height = reader.getHeight(0);
                if (width <= 0 || height <= 0 || width > MAX_WELCOME_CARD_DIM || height > MAX_WELCOME_CARD_DIM) {
                    throw new IllegalArgumentException("PNG dimensions out of allowed range");
                }
                if (reader.read(0) == null) {
                    throw new IllegalArgumentException("Malformed or truncated PNG image");
                }
            } finally {
                reader.dispose();
            }
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalArgumentException("Malformed or truncated PNG image", e);
        }
    }

    // ---------------------------------------------------------------- Member Services Marketplace

    @GetMapping("/services/catalog")
    public List<MemberServiceDTO> servicesCatalog(
            @RequestParam(required = false) sa.cx.athar.model.MemberServiceOffering.ServiceType serviceType) {
        return marketplace.listApprovedCatalog(serviceType);
    }

    @GetMapping("/services")
    public List<MemberServiceDTO> myServices(Authentication auth) {
        return marketplace.listOwned(current(auth).getId());
    }

    @PostMapping("/services")
    @ResponseStatus(HttpStatus.CREATED)
    public MemberServiceDTO createMyService(Authentication auth, @Valid @RequestBody CreateMemberServiceRequest req) {
        return marketplace.create(current(auth).getId(), req);
    }

    @PutMapping("/services/{id}")
    public MemberServiceDTO updateMyService(Authentication auth,
                                            @PathVariable UUID id,
                                            @Valid @RequestBody CreateMemberServiceRequest req) {
        return marketplace.update(current(auth).getId(), id, req);
    }

    @DeleteMapping("/services/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteMyService(Authentication auth, @PathVariable UUID id) {
        marketplace.delete(current(auth).getId(), id);
    }

    @PatchMapping("/services/{id}/toggle")
    public MemberServiceDTO toggleMyService(Authentication auth, @PathVariable UUID id) {
        return marketplace.toggle(current(auth).getId(), id);
    }

    @GetMapping("/service-requests")
    public List<MemberServiceRequestDTO> myServiceRequests(Authentication auth) {
        return marketplace.listRequests(current(auth).getId());
    }

    @PostMapping("/services/{id}/requests")
    @ResponseStatus(HttpStatus.CREATED)
    public MemberServiceRequestDTO requestService(Authentication auth,
                                                  @PathVariable UUID id,
                                                  @Valid @RequestBody MemberServiceRequestDTO.Create req) {
        return marketplace.createRequest(current(auth).getId(), id, req);
    }

    @PatchMapping("/service-requests/{id}/status")
    public MemberServiceRequestDTO updateServiceRequestStatus(Authentication auth,
                                                              @PathVariable UUID id,
                                                              @Valid @RequestBody MemberServiceRequestDTO.UpdateStatus req) {
        return marketplace.updateRequestStatus(current(auth).getId(), id, req.status());
    }

    // ---------------------------------------------------------------- 1-on-1 Mentorship Booking

    @GetMapping("/mentorships")
    public List<MentorshipBookingDTO> myMentorships(Authentication auth) {
        return mentorshipService.listForMember(current(auth).getId());
    }

    @PostMapping("/mentorships")
    @ResponseStatus(HttpStatus.CREATED)
    public MentorshipBookingDTO createMentorship(Authentication auth, @Valid @RequestBody CreateMentorshipRequest req) {
        return mentorshipService.book(current(auth).getId(), req);
    }

    @PatchMapping("/mentorships/{id}/status")
    public MentorshipBookingDTO updateMentorshipStatus(Authentication auth,
                                                       @PathVariable UUID id,
                                                       @Valid @RequestBody UpdateMentorshipStatusRequest req) {
        return mentorshipService.updateStatus(current(auth).getId(), id, req.status());
    }

    @GetMapping("/tickets")
    @Transactional(readOnly = true)
    public List<MemberTicketDTO> myTickets(Authentication auth) {
        return tickets.findByMemberIdOrderByCreatedAtDesc(current(auth).getId()).stream()
                .map(MemberTicketDTO::of).toList();
    }

    @PostMapping("/tickets")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public MemberTicketDTO createMyTicket(Authentication auth, @Valid @RequestBody MemberTicketDTO.Create req) {
        Member m = current(auth);
        SupportTicket.Department dept = req.department() != null
                ? req.department()
                : SupportTicket.Department.MEMBERSHIP;
        SupportTicket.Category category = req.category() != null
                ? req.category()
                : SupportTicket.Category.INQUIRY;
        String redactedMessage = NoteRedactor.redact(req.message().strip());
        String redactedSubject = req.subject() == null || req.subject().isBlank()
                ? null
                : NoteRedactor.redact(req.subject().strip());

        SupportTicket t = new SupportTicket();
        t.setDepartment(dept);
        t.setCategory(category);
        t.setIntent("MEMBER_DIRECT");
        t.setPriority(SupportTicket.defaultPriorityFor(dept));
        t.setSummaryAr(buildTicketSummary(dept, redactedSubject, redactedMessage));
        t.setQuestionRedacted(redactedMessage);
        t.setStatus(SupportTicket.Status.OPEN);
        t.setMemberId(m.getId());
        t.setMembershipNumber(m.getMembershipNumber());
        t.setUpdatedAt(Instant.now());

        SupportTicket saved = tickets.save(t);
        kpis.refreshAfterCommit();
        return MemberTicketDTO.of(saved);
    }

    private static String buildTicketSummary(SupportTicket.Department dept, String subject, String message) {
        String title = subject != null ? subject : message.replaceAll("\\s+", " ").strip();
        if (title.length() > 80) {
            title = title.substring(0, 80).strip() + "…";
        }
        String deptAr = switch (dept) {
            case MEMBERSHIP -> "العضويات";
            case FINANCE -> "المالية";
            case EVENTS -> "الفعاليات";
            case LEGAL -> "الشؤون القانونية";
        };
        return deptAr + ": " + (title.isEmpty() ? "طلب دعم" : title);
    }

    @GetMapping("/tickets/{id}/messages")
    @Transactional(readOnly = true)
    public List<TicketMessageDTO> myTicketMessages(Authentication auth, @PathVariable UUID id) {
        Member m = current(auth);
        tickets.findByIdAndMemberId(id, m.getId()).orElseThrow();
        return ticketMessages.findByTicketIdOrderByCreatedAtAsc(id).stream()
                .map(TicketMessageDTO::of).toList();
    }

    @PostMapping("/tickets/{id}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public TicketMessageDTO replyToMyTicket(Authentication auth,
                                            @PathVariable UUID id,
                                            @Valid @RequestBody TicketMessageDTO.Create req) {
        Member m = current(auth);
        SupportTicket t = ownedTicketForUpdate(id, m.getId());
        if (t.getStatus() == SupportTicket.Status.CLOSED) {
            throw new IllegalStateException("Cannot reply to a closed ticket");
        }
        SupportTicketMessage msg = new SupportTicketMessage();
        msg.setTicketId(t.getId());
        msg.setSenderType(SupportTicketMessage.SenderType.MEMBER);
        msg.setSenderId(m.getId());
        msg.setSenderNameAr(m.getFullNameAr());
        msg.setBodyRedacted(NoteRedactor.redact(req.body().strip()));
        SupportTicketMessage saved = ticketMessages.save(msg);

        t.setStatus(SupportTicket.Status.IN_PROGRESS);
        t.setUpdatedAt(Instant.now());
        kpis.refreshAfterCommit();
        return TicketMessageDTO.of(saved);
    }

    @PostMapping("/tickets/{id}/close")
    @Transactional
    public MemberTicketDTO closeMyTicket(Authentication auth, @PathVariable UUID id) {
        Member m = current(auth);
        SupportTicket t = ownedTicketForUpdate(id, m.getId());
        t.setStatus(SupportTicket.Status.CLOSED);
        t.setUpdatedAt(Instant.now());
        kpis.refreshAfterCommit();
        return MemberTicketDTO.of(t);
    }

    private SupportTicket ownedTicketForUpdate(UUID ticketId, UUID memberId) {
        SupportTicket t = tickets.findByIdForUpdate(ticketId).orElseThrow();
        if (!memberId.equals(t.getMemberId())) {
            throw new NoSuchElementException("Ticket not found");
        }
        return t;
    }

    private Member current(Authentication auth) {
        return members.findByEmailIgnoreCase(auth.getName()).orElseThrow();
    }
}
