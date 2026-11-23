package sa.cx.athar.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.config.TapProperties;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.dto.TapChargeDTO;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.event.AtharEvent.MemberRenewedEvent;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.PaymentRepository;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Coordinates Tap payment initiation and idempotent state application across
 * mock mode, webhooks, and browser return verification.
 */
@Slf4j
@Service
public class PaymentService {

    public record Outcome(Payment.Purpose purpose, Payment.Status status) {}

    private static final Set<String> TERMINAL_FAILURES = Set.of(
            "FAILED", "DECLINED", "CANCELLED", "ABANDONED", "TIMEDOUT", "RESTRICTED", "VOID");

    private final PaymentRepository payments;
    private final MemberRepository members;
    private final TapClient tap;
    private final TapProperties props;
    private final AtharEventBus bus;
    private final PaymentService self;

    @PersistenceContext
    private EntityManager entityManager;

    public PaymentService(PaymentRepository payments, TapClient tap, TapProperties props, AtharEventBus bus) {
        this(payments, null, tap, props, bus, null);
    }

    public PaymentService(PaymentRepository payments, MemberRepository members, TapClient tap, TapProperties props, AtharEventBus bus) {
        this(payments, members, tap, props, bus, null);
    }

    @Autowired
    public PaymentService(PaymentRepository payments, MemberRepository members, TapClient tap,
                          TapProperties props, AtharEventBus bus, @Lazy PaymentService self) {
        this.payments = payments;
        this.members = members;
        this.tap = tap;
        this.props = props;
        this.bus = bus;
        this.self = self;
    }

    @Transactional
    public PaymentCheckoutDTO start(Member member, Payment.Purpose purpose) {
        if (members != null && member.getId() != null) {
            if (entityManager != null) {
                entityManager.flush();
            }
            member = members.findByIdForUpdate(member.getId()).orElse(member);
        }
        int feeHalalas = member.getTier().getAnnualFeeHalalas();
        if (feeHalalas <= 0) {
            throw new IllegalArgumentException("Cannot initiate Tap payment for zero-fee tier");
        }
        for (Payment existing : payments.findByMemberAndStatus(member, Payment.Status.INITIATED)) {
            if (entityManager != null) {
                entityManager.refresh(existing);
            }
            if (existing.getStatus() == Payment.Status.INITIATED) {
                existing.markFailed("CANCELLED", Instant.now());
            }
        }
        Payment p = Payment.create(member, purpose, feeHalalas, UUID.randomUUID().toString());
        payments.save(p);

        if (props.mockMode()) {
            String mockChargeId = "chg_mock_" + p.getReference().replace("-", "");
            p.attachCharge(mockChargeId);
            PaymentService svc = (self != null) ? self : this;
            svc.apply(new TapChargeDTO(mockChargeId, BigDecimal.valueOf(feeHalalas, 2), p.getCurrency(),
                    "CAPTURED", null, null));
            return new PaymentCheckoutDTO(p.getReference(), p.getStatus().name(), null);
        }

        TapChargeDTO charge = tap.createCharge(p, member);
        p.attachCharge(charge.id());
        return new PaymentCheckoutDTO(p.getReference(), p.getStatus().name(), charge.transaction().url());
    }

    /** Idempotent application of a verified Tap charge state (shared by webhook, return, and mock mode). */
    @Transactional
    public Optional<Outcome> apply(TapChargeDTO charge) {
        if (charge == null || charge.id() == null || charge.id().isBlank()) {
            throw new IllegalArgumentException("Missing Tap charge id");
        }
        Optional<Payment> found = payments.findByTapChargeId(charge.id());
        if (found.isEmpty()) {
            log.warn("Ignoring unknown Tap charge {}", charge.id());
            return Optional.empty();
        }
        Payment p = found.get();

        if (charge.reference() != null && charge.reference().transaction() != null
                && !charge.reference().transaction().isBlank()
                && !p.getReference().equals(charge.reference().transaction())) {
            log.error("Transaction reference mismatch for Tap charge {}", charge.id());
            throw new SecurityException("Tap charge transaction reference mismatch");
        }

        if (charge.amount() == null || charge.currency() == null
                || !p.getCurrency().equalsIgnoreCase(charge.currency())
                || charge.amount().compareTo(BigDecimal.valueOf(p.getAmountHalalas(), 2)) != 0) {
            log.error("Amount or currency mismatch for Tap charge {}", charge.id());
            throw new SecurityException("Tap charge amount or currency mismatch");
        }

        String status = charge.status() == null ? "" : charge.status().toUpperCase(Locale.ROOT);
        if ("CAPTURED".equals(status)) {
            Instant now = Instant.now();
            if (p.markCaptured(status, now)) {
                applyMembershipCapture(p, charge.id(), now);
            }
        } else if (TERMINAL_FAILURES.contains(status)) {
            p.markFailed(status, Instant.now());
            log.info("Tap charge {} -> {}", charge.id(), status);
        }

        return Optional.of(new Outcome(p.getPurpose(), p.getStatus()));
    }

    private void applyMembershipCapture(Payment p, String chargeId, Instant now) {
        Member m = p.getMember();
        if (members != null && m.getId() != null) {
            if (entityManager != null) {
                entityManager.flush();
            }
            m = members.findByIdForUpdate(m.getId()).orElse(m);
            if (entityManager != null) {
                entityManager.refresh(m);
            }
        }
        if (m.getStatus() == Member.Status.SUSPENDED) {
            log.warn("Tap charge {} captured for suspended member", chargeId);
            return;
        }
        if (m.getStatus() == Member.Status.PENDING_PAYMENT
                || (p.getPurpose() == Payment.Purpose.JOIN
                    && (m.getStatus() == Member.Status.EXPIRED || m.getStatus() == Member.Status.GRACE_PERIOD))) {
            m.activate(now);
            bus.publish(new MemberJoinedEvent(m.getId(), m.getTier().getCode(), now));
        } else {
            if (p.getPurpose() == Payment.Purpose.JOIN && p.getAmountHalalas() < m.getTier().getAnnualFeeHalalas()) {
                log.warn("Tap charge {} amount {} halalas is less than active tier fee {} halalas for member {}; skipping extension",
                        chargeId, p.getAmountHalalas(), m.getTier().getAnnualFeeHalalas(), m.getId());
                return;
            }
            m.renew(now);
            bus.publish(new MemberRenewedEvent(m.getId(), m.getExpiresAt(), now));
        }
        log.info("Tap charge {} -> CAPTURED ({})", chargeId, p.getPurpose());
    }
}
