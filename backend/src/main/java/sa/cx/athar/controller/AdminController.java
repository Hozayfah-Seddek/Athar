package sa.cx.athar.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PagedModel;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.dto.ApplicationRowDTO;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.dto.TierDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.SupportTicketRepository;
import sa.cx.athar.service.KpiService;

import java.util.List;

/** Staff & operations portal (ROLE_STAFF enforced in SecurityConfig). */
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    public record TierUpdate(@NotBlank String nameAr, @NotBlank String nameEn, @Min(0) int annualFeeHalalas,
                             String benefitsAr, @NotNull MembershipTier.Status status,
                             @NotNull MembershipTier.Visibility visibility) {}

    private final KpiService kpis;
    private final MemberRepository members;
    private final MembershipTierRepository tiers;
    private final SupportTicketRepository tickets;

    @GetMapping("/kpis")
    public KpiSnapshotDTO kpis() {
        return kpis.current();
    }

    @GetMapping("/applications")
    public PagedModel<ApplicationRowDTO> applications(@RequestParam(defaultValue = "0") @Min(0) int page,
                                                      @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return new PagedModel<>(members.findByRole(Member.Role.MEMBER,
                PageRequest.of(page, size, Sort.by("createdAt").descending())).map(ApplicationRowDTO::of));
    }

    @GetMapping("/tiers")
    public List<TierDTO> tiers() {
        return tiers.findAll(Sort.by("annualFeeHalalas")).stream().map(TierDTO::of).toList();
    }

    @GetMapping("/tiers/{id}")
    public TierDTO tier(@PathVariable Long id) {
        return TierDTO.of(tiers.findById(id).orElseThrow());
    }

    @PutMapping("/tiers/{id}")
    @Transactional
    public TierDTO updateTier(@PathVariable Long id, @Valid @RequestBody TierUpdate u) {
        MembershipTier t = tiers.findById(id).orElseThrow();
        t.setNameAr(u.nameAr());
        t.setNameEn(u.nameEn());
        t.setAnnualFeeHalalas(u.annualFeeHalalas());
        t.setBenefitsAr(u.benefitsAr());
        t.setStatus(u.status());
        t.setVisibility(u.visibility());
        return TierDTO.of(t);
    }

    @GetMapping("/tickets")
    public List<SupportTicket> openTickets() {
        return tickets.findByStatusOrderByCreatedAtDesc(SupportTicket.Status.OPEN);
    }
}
