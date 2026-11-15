package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.event.AtharEvent.MemberRenewedEvent;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class MembershipService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final MemberRepository members;
    private final MembershipTierRepository tiers;
    private final PasswordEncoder passwordEncoder;
    private final AtharEventBus bus;

    @Value("${athar.mock.payments:true}")
    private boolean mockPayments;

    @Transactional
    public OnboardingDTO.Result onboard(OnboardingDTO req) {
        MembershipTier tier = tiers.findByCode(req.tierCode())
                .filter(t -> t.getStatus() == MembershipTier.Status.PUBLISHED
                        && t.getVisibility() == MembershipTier.Visibility.PUBLIC)
                .orElseThrow(() -> new IllegalArgumentException("Unknown tier: " + req.tierCode()));
        if (members.existsByEmailIgnoreCase(req.email())) {
            throw new IllegalStateException("Email already registered");
        }

        Member m = new Member();
        // ponytail: random 8-digit number, unique constraint catches the rare collision; switch to a DB sequence if volume grows.
        m.setMembershipNumber("ATH-%08d".formatted(RANDOM.nextInt(100_000_000)));
        m.setFullNameAr(req.fullNameAr());
        m.setFullNameEn(req.fullNameEn());
        m.setEmail(req.email().toLowerCase());
        m.setPhone(req.phone());
        m.setPasswordHash(passwordEncoder.encode(req.password()));
        m.setTier(tier);
        m.setPaymentReference(UUID.randomUUID().toString());
        members.save(m);

        // Free tier or mock gateway: confirm immediately through the same path a real webhook uses.
        if (mockPayments || tier.getAnnualFeeHalalas() == 0) {
            confirmPayment(m.getPaymentReference());
        }
        return new OnboardingDTO.Result(m.getMembershipNumber(), m.getStatus().name(), m.getPaymentReference());
    }

    /** Idempotent: a repeated webhook for an already-active member is a no-op. */
    @Transactional
    public void confirmPayment(String paymentReference) {
        Member m = members.findByPaymentReference(paymentReference)
                .orElseThrow(() -> new IllegalArgumentException("Unknown payment reference"));
        if (m.getStatus() == Member.Status.ACTIVE) return;
        Instant now = Instant.now();
        m.activate(now);
        bus.publish(new MemberJoinedEvent(m.getId(), m.getTier().getCode(), now));
    }

    @Transactional
    public void renew(Long memberId) {
        Member m = members.findById(memberId).orElseThrow();
        Instant now = Instant.now();
        m.renew(now);
        bus.publish(new MemberRenewedEvent(m.getId(), m.getExpiresAt(), now));
    }

    /** Staff-only: new tier starts hidden so it can be reviewed before publishing. */
    @Transactional
    public MembershipTier createDraftTier(String code, String nameAr, String nameEn, int annualFeeHalalas) {
        if (tiers.existsByCode(code)) throw new IllegalStateException("Tier code exists: " + code);
        MembershipTier t = new MembershipTier();
        t.setCode(code);
        t.setNameAr(nameAr);
        t.setNameEn(nameEn);
        t.setAnnualFeeHalalas(annualFeeHalalas);
        t.setStatus(MembershipTier.Status.DRAFT);
        t.setVisibility(MembershipTier.Visibility.PRIVATE);
        return tiers.save(t);
    }
}
