package sa.cx.athar.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.dto.CESScoreDTO;
import sa.cx.athar.dto.CxDomainDTO;
import sa.cx.athar.dto.DirectoryEntryDTO;
import sa.cx.athar.dto.MentorDTO;
import sa.cx.athar.dto.NewsArticleDTO;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.dto.OrgDirectoryEntryDTO;
import sa.cx.athar.dto.TierDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.CxDomainRepository;
import sa.cx.athar.repository.MemberProfileRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.OrganizationRepository;
import sa.cx.athar.service.CesService;
import sa.cx.athar.service.MembershipService;
import sa.cx.athar.service.MentorshipService;
import sa.cx.athar.service.NewsService;
import sa.cx.athar.service.PaymentService;
import sa.cx.athar.service.PaymentWebhookService;

import java.net.URI;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;

/** Unauthenticated endpoints: tier comparison, public directory, domains, organizations, onboarding, CES, webhooks. */
@RestController
@RequestMapping("/api/public")
@RequiredArgsConstructor
public class PublicController {

    private final MembershipTierRepository tiers;
    private final MemberProfileRepository profiles;
    private final OrganizationRepository organizations;
    private final CxDomainRepository domains;
    private final MembershipService membership;
    private final CesService ces;
    private final PaymentWebhookService webhooks;
    private final MentorshipService mentorshipService;
    private final NewsService newsService;
    private final ObjectProvider<MemberRepository> membersProvider;

    @GetMapping("/tiers")
    public List<TierDTO> tiers() {
        return tiers.findByStatusAndVisibilityOrderByAnnualFeeHalalas(
                        MembershipTier.Status.PUBLISHED, MembershipTier.Visibility.PUBLIC)
                .stream().map(TierDTO::of).toList();
    }

    @GetMapping("/domains")
    public List<CxDomainDTO> domains() {
        return domains.findByActiveTrueOrderBySortOrderAscNameArAsc().stream()
                .map(CxDomainDTO::of).toList();
    }

    @GetMapping("/directory")
    public List<DirectoryEntryDTO> directory() {
        return profiles.findPublicDirectory(
                Member.Role.MEMBER,
                EnumSet.of(Member.Status.ACTIVE, Member.Status.GRACE_PERIOD));
    }

    @GetMapping("/organizations")
    public List<OrgDirectoryEntryDTO> organizations() {
        return organizations.findPublicOrganizations(
                Member.Role.MEMBER,
                EnumSet.of(Member.Status.ACTIVE, Member.Status.GRACE_PERIOD));
    }

    @GetMapping("/mentors")
    public List<MentorDTO> mentors() {
        return mentorshipService.listPublicMentors();
    }

    @GetMapping("/news")
    public List<NewsArticleDTO> news() {
        return newsService.listPublished();
    }

    @GetMapping("/news/{slug}")
    public NewsArticleDTO newsBySlug(@PathVariable String slug) {
        return newsService.getPublishedBySlug(slug);
    }

    /** Public, unguessable-token endpoint so Buffer (and social previews) can fetch the saved welcome card PNG. */
    @GetMapping(value = "/welcome-cards/{token}.png", produces = MediaType.IMAGE_PNG_VALUE)
    @org.springframework.transaction.annotation.Transactional(readOnly = true)
    public ResponseEntity<byte[]> welcomeCardImage(@PathVariable java.util.UUID token) {
        MemberRepository repo = membersProvider.getIfAvailable();
        if (repo == null) return ResponseEntity.notFound().build();
        return repo.findByWelcomeCardToken(token)
                .map(Member::getWelcomeCardPng)
                .filter(bytes -> bytes != null && bytes.length > 0)
                .map(bytes -> ResponseEntity.ok()
                        .contentType(MediaType.IMAGE_PNG)
                        .cacheControl(CacheControl.maxAge(java.time.Duration.ofDays(1)).cachePublic())
                        .body(bytes))
                .orElseGet(() -> ResponseEntity.notFound().build());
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
    public void paymentWebhook(@RequestBody(required = false) String rawBody,
                               @RequestHeader(value = "hashstring", required = false) String hashstring) {
        webhooks.handleWebhook(rawBody, hashstring);
    }

    /** Tap browser redirect target. Verifies charge with Tap, then sends the user back into the SPA. */
    @GetMapping("/payments/return")
    public ResponseEntity<Void> paymentReturn(@RequestParam("tap_id") String tapId) {
        PaymentService.Outcome outcome = webhooks.handleReturn(tapId);
        String page = outcome.purpose() == Payment.Purpose.RENEW ? "/member" : "/login";
        return ResponseEntity.status(HttpStatus.FOUND)
                .location(URI.create(page + "?payment=" + outcome.status().name().toLowerCase(Locale.ROOT)))
                .build();
    }
}
