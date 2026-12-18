package sa.cx.athar.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PagedModel;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.dto.ApplicationRowDTO;
import sa.cx.athar.dto.BankTransferPaymentDTO;
import sa.cx.athar.dto.CxDomainDTO;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.dto.MemberServiceDTO;
import sa.cx.athar.dto.NewsArticleDTO;
import sa.cx.athar.dto.NewsArticleInput;
import sa.cx.athar.dto.TicketMessageDTO;
import sa.cx.athar.dto.TicketRowDTO;
import sa.cx.athar.dto.TierDTO;
import sa.cx.athar.model.CxDomain;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MemberServiceOffering;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.model.SupportTicketMessage;
import sa.cx.athar.repository.CxDomainRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.PaymentRepository;
import sa.cx.athar.repository.SupportTicketMessageRepository;
import sa.cx.athar.repository.SupportTicketRepository;
import sa.cx.athar.service.BufferClient;
import sa.cx.athar.service.KpiService;
import sa.cx.athar.service.MemberServiceMarketplaceService;
import sa.cx.athar.service.MembershipService;
import sa.cx.athar.service.NewsService;
import sa.cx.athar.service.NoteRedactor;
import sa.cx.athar.service.PaymentService;

import java.time.Instant;
import java.time.LocalDate;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Staff & operations portal (ROLE_STAFF enforced in SecurityConfig for /api/admin/**). */
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    public record TierUpdate(@NotBlank @Size(max = 120) String nameAr, @NotBlank @Size(max = 120) String nameEn,
                             @Min(0) int annualFeeHalalas, @Min(1) @Max(120) Integer durationMonths,
                             String benefitsAr,
                             @NotNull MembershipTier.Status status, @NotNull MembershipTier.Visibility visibility,
                             @NotNull Member.AccountType audience, String cardBgImage) {}

    /** New tiers always start as DRAFT + PRIVATE so they can be reviewed before publishing. */
    public record TierCreate(@NotBlank @Pattern(regexp = "^[A-Z][A-Z0-9_]{1,39}$") String code,
                             @NotBlank @Size(max = 120) String nameAr, @NotBlank @Size(max = 120) String nameEn,
                             @Min(0) int annualFeeHalalas, @Min(1) @Max(120) Integer durationMonths,
                             Member.AccountType audience, String cardBgImage) {}

    public record WelcomePostUpdate(@NotNull Member.WelcomePostStatus status, LocalDate scheduledFor) {}

    public record WelcomePostPublishResult(ApplicationRowDTO member, boolean mocked, List<String> postIds, boolean hasCardImage) {}

    public record StatusActionRequest(@Size(max = 500) String reason, Long version) {
        public StatusActionRequest(String reason) {
            this(reason, null);
        }
    }

    public record StaffDTO(UUID id, String fullNameAr) {}

    private final KpiService kpis;
    private final MembershipService membership;
    private final PaymentService paymentService;
    private final MemberRepository members;
    private final MembershipTierRepository tiers;
    private final SupportTicketRepository tickets;
    private final SupportTicketMessageRepository ticketMessages;
    private final CxDomainRepository domains;
    private final PaymentRepository payments;
    private final NewsService newsService;
    private final MemberServiceMarketplaceService marketplace;
    private final org.springframework.beans.factory.ObjectProvider<BufferClient> bufferProvider;

    // ---------------------------------------------------------------- KPIs

    @GetMapping("/kpis")
    public KpiSnapshotDTO kpis(@RequestParam(defaultValue = "false") boolean fresh) {
        return fresh ? kpis.refresh() : kpis.current();
    }

    // ---------------------------------------------------------------- Applications / members

    @GetMapping("/applications")
    public PagedModel<ApplicationRowDTO> applications(@RequestParam(defaultValue = "0") @Min(0) int page,
                                                      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
                                                      @RequestParam(required = false) Member.Status status,
                                                      @RequestParam(required = false) @Size(max = 100) String q) {
        var statuses = status == null ? EnumSet.allOf(Member.Status.class) : EnumSet.of(status);
        return new PagedModel<>(members.search(Member.Role.MEMBER, statuses, likePattern(q),
                PageRequest.of(page, size, Sort.by("createdAt").descending())).map(ApplicationRowDTO::of));
    }

    @PostMapping("/applications/{id}/approve")
    @Transactional
    public ApplicationRowDTO approve(@PathVariable UUID id, @Valid @RequestBody(required = false) StatusActionRequest req) {
        Member m = membership.approve(id);
        m.setStatusReason(cleanReason(req));
        return ApplicationRowDTO.of(m);
    }

    @PostMapping("/applications/{id}/reject")
    @Transactional
    public ApplicationRowDTO reject(@PathVariable UUID id, @Valid @RequestBody(required = false) StatusActionRequest req) {
        Member m = membership.reject(id);
        m.setStatusReason(cleanReason(req));
        return ApplicationRowDTO.of(m);
    }

    @PostMapping("/applications/{id}/suspend")
    @Transactional
    public ApplicationRowDTO suspend(@PathVariable UUID id, @Valid @RequestBody(required = false) StatusActionRequest req) {
        Member m = member(id);
        m.suspend();
        m.setStatusReason(cleanReason(req));
        return afterMemberChange(m);
    }

    @PostMapping("/applications/{id}/reinstate")
    @Transactional
    public ApplicationRowDTO reinstate(@PathVariable UUID id, @Valid @RequestBody(required = false) StatusActionRequest req) {
        Member m = member(id);
        m.reinstate(Instant.now());
        m.setStatusReason(cleanReason(req));
        return afterMemberChange(m);
    }

    @PatchMapping("/applications/{id}/welcome-post")
    @Transactional
    public ApplicationRowDTO updateWelcomePost(@PathVariable UUID id, @Valid @RequestBody WelcomePostUpdate req) {
        return ApplicationRowDTO.of(membership.updateWelcomePost(id, req.status(), req.scheduledFor()));
    }

    /**
     * Idempotent, resumable welcome-post publishing via Buffer.
     * Uses {@code noRollbackFor = IllegalStateException.class} so post IDs from channels that succeeded
     * stay durably committed if a later channel fails; retries publish only to the remaining failed channels.
     */
    @PostMapping("/applications/{id}/welcome-post/publish")
    @Transactional(noRollbackFor = IllegalStateException.class)
    public WelcomePostPublishResult publishWelcomePost(@PathVariable UUID id) {
        Member m = members.findByIdForUpdate(id).orElseThrow();
        BufferClient buffer = bufferProvider.getIfAvailable();
        if (buffer == null) {
            throw new IllegalStateException("Buffer client is not configured");
        }
        var existingByChannel = BufferClient.parseStoredPostIds(m.getBufferPostIds());
        String imageUrl = buffer.buildPublicCardUrl(m.getWelcomeCardToken());
        if (m.getWelcomePostStatus() == Member.WelcomePostStatus.PUBLISHED && !existingByChannel.isEmpty()) {
            return new WelcomePostPublishResult(
                    ApplicationRowDTO.of(m),
                    existingByChannel.containsKey("mock"),
                    List.copyOf(existingByChannel.values()),
                    imageUrl != null);
        }
        String caption = buffer.buildWelcomeCaption(m);
        BufferClient.PublishResult result = buffer.publishWelcomePost(caption, imageUrl, existingByChannel);
        if (!result.postIdsByChannel().isEmpty()) {
            m.setBufferPostIds(BufferClient.serializePostIds(result.postIdsByChannel()));
            members.saveAndFlush(m);
        }
        if (!result.isComplete()) {
            throw new IllegalStateException(result.error());
        }
        Member updated = membership.updateWelcomePost(id, Member.WelcomePostStatus.PUBLISHED, m.getWelcomePostScheduledFor());
        return new WelcomePostPublishResult(ApplicationRowDTO.of(updated), result.mocked(), result.postIds(), imageUrl != null);
    }

    @GetMapping("/staff")
    public List<StaffDTO> staff() {
        return members.findByRoleOrderByFullNameAr(Member.Role.STAFF).stream()
                .map(m -> new StaffDTO(m.getId(), m.getFullNameAr()))
                .toList();
    }

    // ---------------------------------------------------------------- Tiers

    @GetMapping("/tiers")
    public List<TierDTO> tiers() {
        return tiers.findAll(Sort.by("annualFeeHalalas")).stream().map(TierDTO::of).toList();
    }

    @GetMapping("/tiers/{id}")
    public TierDTO tier(@PathVariable UUID id) {
        return TierDTO.of(tiers.findById(id).orElseThrow());
    }

    private static final int MAX_CARD_BG_CHARS = 1_500_000;
    private static final java.util.regex.Pattern CARD_BG_DATA_URL =
            java.util.regex.Pattern.compile("^data:image/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$");

    private static String sanitizeCardBg(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String trimmed = raw.strip();
        if (trimmed.length() > MAX_CARD_BG_CHARS || !CARD_BG_DATA_URL.matcher(trimmed).matches()) {
            throw new IllegalArgumentException("Invalid card background image; use PNG, JPG, or WebP up to 1 MB");
        }
        return trimmed;
    }

    @PostMapping("/tiers")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public TierDTO createTier(@Valid @RequestBody TierCreate c) {
        int duration = c.durationMonths() != null ? c.durationMonths() : 12;
        String cardBg = sanitizeCardBg(c.cardBgImage());
        MembershipTier created = membership.createDraftTier(c.code(), c.nameAr().strip(), c.nameEn().strip(),
                c.annualFeeHalalas(), c.audience(), duration);
        if (cardBg != null) {
            created.setCardBgImage(cardBg);
        }
        return TierDTO.of(created);
    }

    @PutMapping("/tiers/{id}")
    @Transactional
    public TierDTO updateTier(@PathVariable UUID id, @Valid @RequestBody TierUpdate u) {
        MembershipTier t = tiers.findById(id).orElseThrow();
        t.setNameAr(u.nameAr().strip());
        t.setNameEn(u.nameEn().strip());
        t.setAnnualFeeHalalas(u.annualFeeHalalas());
        if (u.durationMonths() != null) {
            t.setDurationMonths(u.durationMonths());
        }
        t.setBenefitsAr(u.benefitsAr() == null || u.benefitsAr().isBlank() ? null : u.benefitsAr().strip());
        t.setStatus(u.status());
        t.setVisibility(u.visibility());
        t.setAudience(u.audience());
        if (u.cardBgImage() != null) {
            t.setCardBgImage(sanitizeCardBg(u.cardBgImage()));
        }
        kpis.refreshAfterCommit(); // tier names and fees feed the revenue and per-tier KPIs
        return TierDTO.of(t);
    }

    // ---------------------------------------------------------------- CX Domains (Q8)

    @GetMapping("/domains")
    public List<CxDomainDTO> listDomains() {
        return domains.findAllByOrderBySortOrderAscNameArAsc().stream().map(CxDomainDTO::of).toList();
    }

    @PostMapping("/domains")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public CxDomainDTO createDomain(@Valid @RequestBody CxDomainDTO.Input req) {
        String nameAr = req.nameAr().strip();
        if (domains.existsByNameArIgnoreCase(nameAr)) {
            throw new IllegalStateException("Domain already exists: " + nameAr);
        }
        CxDomain d = new CxDomain();
        d.setNameAr(nameAr);
        d.setNameEn(req.nameEn() == null || req.nameEn().isBlank() ? null : req.nameEn().strip());
        d.setCategory(req.category() == null || req.category().isBlank() ? "المجالات المهنية" : req.category().strip());
        d.setActive(req.active() == null || req.active());
        d.setSortOrder(req.sortOrder() != null ? req.sortOrder() : 0);
        return CxDomainDTO.of(domains.save(d));
    }

    @PutMapping("/domains/{id}")
    @Transactional
    public CxDomainDTO updateDomain(@PathVariable UUID id, @Valid @RequestBody CxDomainDTO.Input req) {
        CxDomain d = domains.findById(id).orElseThrow();
        d.setNameAr(req.nameAr().strip());
        d.setNameEn(req.nameEn() == null || req.nameEn().isBlank() ? null : req.nameEn().strip());
        d.setCategory(req.category() == null || req.category().isBlank() ? "المجالات المهنية" : req.category().strip());
        if (req.active() != null) d.setActive(req.active());
        if (req.sortOrder() != null) d.setSortOrder(req.sortOrder());
        return CxDomainDTO.of(d);
    }

    @DeleteMapping("/domains/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Transactional
    public void deleteDomain(@PathVariable UUID id) {
        if (!domains.existsById(id)) {
            throw new java.util.NoSuchElementException("Domain not found");
        }
        domains.deleteById(id);
    }

    // ---------------------------------------------------------------- News & Editorial Announcements

    @GetMapping("/news")
    public List<NewsArticleDTO> news() {
        return newsService.listAllAdmin();
    }

    @PostMapping("/news")
    @ResponseStatus(HttpStatus.CREATED)
    public NewsArticleDTO createNews(@Valid @RequestBody NewsArticleInput req, Authentication auth) {
        return newsService.create(req, auth != null ? auth.getName() : null);
    }

    @PutMapping("/news/{id}")
    public NewsArticleDTO updateNews(@PathVariable UUID id, @Valid @RequestBody NewsArticleInput req) {
        return newsService.update(id, req);
    }

    @DeleteMapping("/news/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteNews(@PathVariable UUID id) {
        newsService.delete(id);
    }

    // ---------------------------------------------------------------- Bank Transfer Reconciliation (Q6 & Q7)

    @GetMapping("/payments/bank-transfers")
    @Transactional(readOnly = true)
    public List<BankTransferPaymentDTO> bankTransfers() {
        return payments.findByPaymentMethodOrderByCreatedAtDesc(Payment.PaymentMethod.BANK_TRANSFER).stream()
                .map(BankTransferPaymentDTO::of).toList();
    }

    @PostMapping("/payments/{id}/confirm")
    @Transactional
    public BankTransferPaymentDTO confirmBankTransfer(@PathVariable UUID id) {
        BankTransferPaymentDTO res = paymentService.confirmBankTransfer(id);
        kpis.refreshAfterCommit();
        return res;
    }

    @PostMapping("/payments/{id}/reject")
    @Transactional
    public BankTransferPaymentDTO rejectBankTransfer(@PathVariable UUID id) {
        return paymentService.rejectBankTransfer(id);
    }

    // ---------------------------------------------------------------- AI support tickets

    /** Optional filters; with none, returns every ticket newest first. */
    @GetMapping("/tickets")
    public List<TicketRowDTO> tickets(@RequestParam(required = false) SupportTicket.Status status,
                                      @RequestParam(required = false) SupportTicket.Department department,
                                      @RequestParam(required = false) SupportTicket.Priority priority) {
        var statuses = status == null ? EnumSet.allOf(SupportTicket.Status.class) : EnumSet.of(status);
        var departments = department == null ? EnumSet.allOf(SupportTicket.Department.class) : EnumSet.of(department);
        var priorities = priority == null ? EnumSet.allOf(SupportTicket.Priority.class) : EnumSet.of(priority);
        return tickets.findByStatusInAndDepartmentInAndPriorityInOrderByCreatedAtDesc(statuses, departments, priorities)
                .stream().map(TicketRowDTO::of).toList();
    }

    @PatchMapping("/tickets/{id}")
    @Transactional
    public TicketRowDTO updateTicket(@PathVariable UUID id, @RequestBody TicketRowDTO.Update u) {
        if (u.staffNote() != null && u.staffNote().length() > 2000) {
            throw new IllegalArgumentException("staffNote must be at most 2000 characters");
        }
        boolean changeAssignee = u.assignedTo() != null;
        UUID assignee = null;
        if (changeAssignee && !u.assignedTo().isBlank()) {
            try {
                assignee = UUID.fromString(u.assignedTo().strip());
            } catch (IllegalArgumentException e) {
                throw new IllegalArgumentException("Invalid assignee id");
            }
            Member staffMember = members.findById(assignee)
                    .filter(m -> m.getRole() == Member.Role.STAFF)
                    .orElseThrow(() -> new IllegalArgumentException("Assignee must be a staff member"));
            assignee = staffMember.getId();
        }
        SupportTicket t = tickets.findByIdForUpdate(id).orElseThrow();
        t.triage(u.status(), u.priority(), NoteRedactor.redact(u.staffNote()), assignee, changeAssignee, Instant.now());
        kpis.refreshAfterCommit();
        return TicketRowDTO.of(t);
    }

    @GetMapping("/tickets/{id}/messages")
    public List<TicketMessageDTO> ticketMessages(@PathVariable UUID id) {
        if (!tickets.existsById(id)) {
            throw new java.util.NoSuchElementException("Ticket not found");
        }
        return ticketMessages.findByTicketIdOrderByCreatedAtAsc(id).stream()
                .map(TicketMessageDTO::of).toList();
    }

    @PostMapping("/tickets/{id}/messages")
    @ResponseStatus(HttpStatus.CREATED)
    @Transactional
    public TicketMessageDTO replyToTicket(@PathVariable UUID id,
                                          @Valid @RequestBody TicketMessageDTO.Create req,
                                          Authentication auth) {
        SupportTicket t = tickets.findByIdForUpdate(id).orElseThrow();
        if (t.getStatus() == SupportTicket.Status.CLOSED) {
            throw new IllegalStateException("Cannot reply to a closed ticket");
        }
        Member staff = auth == null ? null : members.findByEmailIgnoreCase(auth.getName()).orElse(null);
        SupportTicketMessage msg = new SupportTicketMessage();
        msg.setTicketId(t.getId());
        msg.setSenderType(SupportTicketMessage.SenderType.STAFF);
        msg.setSenderId(staff != null ? staff.getId() : null);
        msg.setSenderNameAr(staff != null ? staff.getFullNameAr() : "فريق الدعم");
        msg.setBodyRedacted(NoteRedactor.redact(req.body().strip()));
        SupportTicketMessage saved = ticketMessages.save(msg);

        if (t.getMemberId() != null) {
            t.setStatus(SupportTicket.Status.WAITING_FOR_MEMBER);
        } else if (t.getStatus() == SupportTicket.Status.OPEN) {
            t.setStatus(SupportTicket.Status.IN_PROGRESS);
        }
        t.setUpdatedAt(Instant.now());
        kpis.refreshAfterCommit();
        return TicketMessageDTO.of(saved);
    }

    // ---------------------------------------------------------------- helpers

    private Member member(UUID id) {
        Member m = members.findByIdForUpdate(id).orElseThrow();
        if (m.getRole() != Member.Role.MEMBER) {
            throw new IllegalArgumentException("Staff accounts are managed outside the applications registry");
        }
        return m;
    }

    private static String cleanReason(StatusActionRequest req) {
        if (req == null || req.reason() == null || req.reason().isBlank()) return null;
        return NoteRedactor.redact(req.reason().strip());
    }

    // ---------------------------------------------------------------- Organization Services Moderation

    @GetMapping("/services")
    public List<MemberServiceDTO> listServices(
            @RequestParam(required = false) MemberServiceOffering.ApprovalStatus status) {
        return marketplace.listForAdmin(status);
    }

    @PostMapping("/services/{id}/approve")
    public MemberServiceDTO approveService(@PathVariable UUID id,
                                           @Valid @RequestBody(required = false) StatusActionRequest req) {
        return marketplace.approve(id, req == null ? null : req.version());
    }

    @PostMapping("/services/{id}/reject")
    public MemberServiceDTO rejectService(@PathVariable UUID id,
                                          @Valid @RequestBody(required = false) StatusActionRequest req) {
        return marketplace.reject(id, req == null ? null : req.reason(), req == null ? null : req.version());
    }

    private ApplicationRowDTO afterMemberChange(Member m) {
        kpis.refreshAfterCommit();
        return ApplicationRowDTO.of(m);
    }

    /**
     * Case-insensitive "contains" pattern; blank search matches everything. {@code ! % _} typed by
     * staff are escaped so they match literally (the queries declare {@code escape '!'}).
     */
    static String likePattern(String q) {
        if (q == null || q.isBlank()) return "%";
        String literal = q.strip().toLowerCase(Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_");
        return "%" + literal + "%";
    }
}
