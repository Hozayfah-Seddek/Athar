package sa.cx.athar.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PagedModel;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.dto.ApplicationRowDTO;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.dto.TicketRowDTO;
import sa.cx.athar.dto.TierDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.SupportTicketRepository;
import sa.cx.athar.service.KpiService;
import sa.cx.athar.service.MembershipService;

import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;

/** Staff & operations portal (ROLE_STAFF enforced in SecurityConfig for /api/admin/**). */
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    public record TierUpdate(@NotBlank @Size(max = 120) String nameAr, @NotBlank @Size(max = 120) String nameEn,
                             @Min(0) int annualFeeHalalas, String benefitsAr,
                             @NotNull MembershipTier.Status status, @NotNull MembershipTier.Visibility visibility) {}

    /** New tiers always start as DRAFT + PRIVATE so they can be reviewed before publishing. */
    public record TierCreate(@NotBlank @Pattern(regexp = "^[A-Z][A-Z0-9_]{1,39}$") String code,
                             @NotBlank @Size(max = 120) String nameAr, @NotBlank @Size(max = 120) String nameEn,
                             @Min(0) int annualFeeHalalas) {}

    private final KpiService kpis;
    private final MembershipService membership;
    private final MemberRepository members;
    private final MembershipTierRepository tiers;
    private final SupportTicketRepository tickets;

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

    @PostMapping("/applications/{id}/suspend")
    @Transactional
    public ApplicationRowDTO suspend(@PathVariable Long id) {
        Member m = member(id);
        m.suspend();
        return afterMemberChange(m);
    }

    @PostMapping("/applications/{id}/reinstate")
    @Transactional
    public ApplicationRowDTO reinstate(@PathVariable Long id) {
        Member m = member(id);
        m.reinstate(Instant.now());
        return afterMemberChange(m);
    }

    /** Offline bank transfer received: confirm through the same idempotent path the payment webhook uses. */
    @PostMapping("/applications/{id}/approve-payment")
    @Transactional
    public ApplicationRowDTO approvePayment(@PathVariable Long id) {
        Member m = member(id);
        if (m.getStatus() != Member.Status.PENDING_PAYMENT) {
            throw new IllegalStateException("Only PENDING_PAYMENT applications can be approved");
        }
        membership.confirmPayment(m.getPaymentReference());
        return afterMemberChange(m);
    }

    // ---------------------------------------------------------------- Tiers

    @GetMapping("/tiers")
    public List<TierDTO> tiers() {
        return tiers.findAll(Sort.by("annualFeeHalalas")).stream().map(TierDTO::of).toList();
    }

    @GetMapping("/tiers/{id}")
    public TierDTO tier(@PathVariable Long id) {
        return TierDTO.of(tiers.findById(id).orElseThrow());
    }

    @PostMapping("/tiers")
    @ResponseStatus(HttpStatus.CREATED)
    public TierDTO createTier(@Valid @RequestBody TierCreate c) {
        return TierDTO.of(membership.createDraftTier(c.code(), c.nameAr().strip(), c.nameEn().strip(),
                c.annualFeeHalalas()));
    }

    @PutMapping("/tiers/{id}")
    @Transactional
    public TierDTO updateTier(@PathVariable Long id, @Valid @RequestBody TierUpdate u) {
        MembershipTier t = tiers.findById(id).orElseThrow();
        t.setNameAr(u.nameAr().strip());
        t.setNameEn(u.nameEn().strip());
        t.setAnnualFeeHalalas(u.annualFeeHalalas());
        t.setBenefitsAr(u.benefitsAr() == null || u.benefitsAr().isBlank() ? null : u.benefitsAr().strip());
        t.setStatus(u.status());
        t.setVisibility(u.visibility());
        return TierDTO.of(t);
    }

    // ---------------------------------------------------------------- AI support tickets

    /** Optional filters; with none, returns every ticket newest first. */
    @GetMapping("/tickets")
    public List<TicketRowDTO> tickets(@RequestParam(required = false) SupportTicket.Status status,
                                      @RequestParam(required = false) SupportTicket.Department department) {
        var statuses = status == null ? EnumSet.allOf(SupportTicket.Status.class) : EnumSet.of(status);
        var departments = department == null ? EnumSet.allOf(SupportTicket.Department.class) : EnumSet.of(department);
        return tickets.findByStatusInAndDepartmentInOrderByCreatedAtDesc(statuses, departments).stream()
                .map(TicketRowDTO::of).toList();
    }

    @PatchMapping("/tickets/{id}")
    @Transactional
    public TicketRowDTO updateTicket(@PathVariable Long id, @RequestBody TicketRowDTO.Update u) {
        if (u.staffNote() != null && u.staffNote().length() > 2000) {
            throw new IllegalArgumentException("staffNote must be at most 2000 characters");
        }
        SupportTicket t = tickets.findById(id).orElseThrow();
        t.triage(u.status(), u.staffNote(), Instant.now());
        tickets.flush();
        kpis.refresh();
        return TicketRowDTO.of(t);
    }

    // ---------------------------------------------------------------- helpers

    private Member member(Long id) {
        Member m = members.findById(id).orElseThrow();
        if (m.getRole() != Member.Role.MEMBER) {
            throw new IllegalArgumentException("Staff accounts are managed outside the applications registry");
        }
        return m;
    }

    private ApplicationRowDTO afterMemberChange(Member m) {
        members.flush();
        kpis.refresh();
        return ApplicationRowDTO.of(m);
    }

    /** Case-insensitive "contains" pattern; blank search matches everything. */
    static String likePattern(String q) {
        if (q == null || q.isBlank()) return "%";
        return "%" + q.strip().toLowerCase(Locale.ROOT) + "%";
    }
}
