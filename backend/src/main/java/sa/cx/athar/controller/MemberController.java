package sa.cx.athar.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.dto.CESScoreDTO;
import sa.cx.athar.dto.MemberDashboardDTO;
import sa.cx.athar.dto.MemberProfileDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MemberProfile;
import sa.cx.athar.repository.MemberProfileRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.service.CesService;
import sa.cx.athar.service.MembershipService;

import java.time.Instant;
import java.util.Objects;

/** Self-service: every endpoint is scoped to the signed-in principal (no member id in the URL). */
@RestController
@RequestMapping("/api/member")
@RequiredArgsConstructor
public class MemberController {

    private final MemberRepository members;
    private final MemberProfileRepository profiles;
    private final MembershipService membership;
    private final CesService ces;

    @GetMapping("/me")
    public MemberDashboardDTO dashboard(Authentication auth) {
        return MemberDashboardDTO.of(current(auth));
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

    private Member current(Authentication auth) {
        return members.findByEmailIgnoreCase(auth.getName()).orElseThrow();
    }
}
