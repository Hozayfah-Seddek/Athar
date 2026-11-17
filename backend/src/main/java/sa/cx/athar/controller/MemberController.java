package sa.cx.athar.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.dto.CESScoreDTO;
import sa.cx.athar.dto.MemberDashboardDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.service.CesService;
import sa.cx.athar.service.MembershipService;

/** Self-service: every endpoint is scoped to the signed-in principal (no member id in the URL). */
@RestController
@RequestMapping("/api/member")
@RequiredArgsConstructor
public class MemberController {

    private final MemberRepository members;
    private final MembershipService membership;
    private final CesService ces;

    @GetMapping("/me")
    public MemberDashboardDTO dashboard(Authentication auth) {
        return MemberDashboardDTO.of(current(auth));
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
