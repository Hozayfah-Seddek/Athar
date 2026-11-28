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
import sa.cx.athar.dto.MemberDashboardDTO;
import sa.cx.athar.dto.MemberProfileDTO;
import sa.cx.athar.dto.MemberTicketDTO;
import sa.cx.athar.dto.PartnerOfferDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.dto.TicketMessageDTO;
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
import sa.cx.athar.repository.SupportTicketMessageRepository;
import sa.cx.athar.repository.SupportTicketRepository;
import sa.cx.athar.service.CesService;
import sa.cx.athar.service.KpiService;
import sa.cx.athar.service.MembershipService;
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
        return MemberDashboardDTO.of(
                m, eventsAttended, workshopsAttended, volunteerCount, cesResponses, pendingBankRef, upgradeOptions);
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
        t.setPriority(priorityForCategory(category));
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

    private static SupportTicket.Priority priorityForCategory(SupportTicket.Category category) {
        return switch (category) {
            case COMPLAINT -> SupportTicket.Priority.HIGH;
            case SUGGESTION -> SupportTicket.Priority.LOW;
            default -> SupportTicket.Priority.NORMAL;
        };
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
