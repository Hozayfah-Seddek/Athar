package sa.cx.athar.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.event.AtharEvent.MemberRenewedEvent;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.UUID;

@Service
public class MembershipService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final MemberRepository members;
    private final MembershipTierRepository tiers;
    private final PasswordEncoder passwordEncoder;
    private final AtharEventBus bus;
    private final PaymentService payments;
    private final MembershipService self;

    @Autowired
    public MembershipService(MemberRepository members, MembershipTierRepository tiers,
                             PasswordEncoder passwordEncoder, AtharEventBus bus,
                             PaymentService payments, @Lazy MembershipService self) {
        this.members = members;
        this.tiers = tiers;
        this.passwordEncoder = passwordEncoder;
        this.bus = bus;
        this.payments = payments;
        this.self = self;
    }

    public MembershipService(MemberRepository members, MembershipTierRepository tiers,
                             PasswordEncoder passwordEncoder, AtharEventBus bus,
                             PaymentService payments) {
        this(members, tiers, passwordEncoder, bus, payments, null);
    }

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

        if (tier.getAnnualFeeHalalas() == 0) {
            String ref = UUID.randomUUID().toString();
            m.setPaymentReference(ref);
            members.save(m);
            Instant now = Instant.now();
            m.activate(now);
            bus.publish(new MemberJoinedEvent(m.getId(), tier.getCode(), now));
            return new OnboardingDTO.Result(m.getMembershipNumber(), m.getStatus().name(), ref, null);
        }

        members.save(m);
        // ponytail: Tap call runs inside the onboarding tx so a gateway failure rolls back the member
        // (user can simply retry). Holds one DB connection ~1-2s; move to outbox/after-commit if volume grows.
        PaymentCheckoutDTO checkout = payments.start(m, Payment.Purpose.JOIN);
        m.setPaymentReference(checkout.reference());
        return new OnboardingDTO.Result(m.getMembershipNumber(), m.getStatus().name(),
                checkout.reference(), checkout.checkoutUrl());
    }

    @Transactional
    public PaymentCheckoutDTO startRenewal(Long memberId) {
        Member m = members.findById(memberId).orElseThrow();
        if (m.getStatus() == Member.Status.PENDING_PAYMENT) {
            if (m.getTier().getAnnualFeeHalalas() == 0) {
                Instant now = Instant.now();
                m.activate(now);
                bus.publish(new MemberJoinedEvent(m.getId(), m.getTier().getCode(), now));
                return new PaymentCheckoutDTO(UUID.randomUUID().toString(), Payment.Status.CAPTURED.name(), null);
            }
            PaymentCheckoutDTO checkout = payments.start(m, Payment.Purpose.JOIN);
            m.setPaymentReference(checkout.reference());
            return checkout;
        }
        if (m.getStatus() != Member.Status.ACTIVE && m.getStatus() != Member.Status.EXPIRED) {
            throw new IllegalStateException("Cannot renew member in status " + m.getStatus());
        }
        if (m.getTier().getAnnualFeeHalalas() == 0) {
            (self != null ? self : this).renew(memberId);
            return new PaymentCheckoutDTO(UUID.randomUUID().toString(), Payment.Status.CAPTURED.name(), null);
        }
        return payments.start(m, Payment.Purpose.RENEW);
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
