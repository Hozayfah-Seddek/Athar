package sa.cx.athar.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.dto.CESScoreDTO;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.dto.TierDTO;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.service.CesService;
import sa.cx.athar.service.MembershipService;
import sa.cx.athar.service.PaymentWebhookService;

import java.util.List;

/** Unauthenticated endpoints: tier comparison, onboarding, anonymous CES pulse, payment webhook. */
@RestController
@RequestMapping("/api/public")
@RequiredArgsConstructor
public class PublicController {

    private final MembershipTierRepository tiers;
    private final MembershipService membership;
    private final CesService ces;
    private final PaymentWebhookService webhooks;

    @GetMapping("/tiers")
    public List<TierDTO> tiers() {
        return tiers.findByStatusAndVisibilityOrderByAnnualFeeHalalas(
                        MembershipTier.Status.PUBLISHED, MembershipTier.Visibility.PUBLIC)
                .stream().map(TierDTO::of).toList();
    }

    @PostMapping("/onboarding")
    @ResponseStatus(HttpStatus.CREATED)
    public OnboardingDTO.Result onboard(@Valid @RequestBody OnboardingDTO req) {
        return membership.onboard(req);
    }

    @PostMapping("/ces")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void anonymousCes(@Valid @RequestBody CESScoreDTO dto) {
        ces.submit(null, dto);
    }

    @PostMapping("/webhooks/payments")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void paymentWebhook(@RequestBody String rawBody,
                               @RequestHeader(value = "X-Signature", required = false) String signature) {
        webhooks.handle(rawBody, signature);
    }
}
