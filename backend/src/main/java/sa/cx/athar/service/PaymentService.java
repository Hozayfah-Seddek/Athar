package sa.cx.athar.service;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.config.TapProperties;
import sa.cx.athar.dto.BankTransferPaymentDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.dto.TapChargeDTO;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.event.AtharEvent.MemberRenewedEvent;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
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
        return startInternal(member, purpose, null, null);
    }

    @Transactional
    public PaymentCheckoutDTO start(Member member, Payment.Purpose purpose, int amountHalalas, MembershipTier targetTier) {
        return startInternal(member, purpose, amountHalalas, targetTier);
    }

    private PaymentCheckoutDTO startInternal(Member member, Payment.Purpose purpose,
                                             Integer explicitAmountHalalas, MembershipTier targetTier) {
        member = lockAndRefresh(member);
        int amountHalalas = explicitAmountHalalas != null
                ? explicitAmountHalalas
                : member.getTier().getAnnualFeeHalalas();
        if (amountHalalas <= 0) {
            throw new IllegalArgumentException("Cannot initiate Tap payment for zero-fee tier");
        }
        for (Payment existing : payments.findByMemberAndStatus(member, Payment.Status.INITIATED)) {
            if (entityManager != null) {
                entityManager.refresh(existing);
            }
            if (existing.getStatus() == Payment.Status.INITIATED) {
                if (existing.getPaymentMethod() == Payment.PaymentMethod.BANK_TRANSFER) {
                    throw new IllegalStateException("Cannot start electronic payment while a bank transfer is pending review");
                }
                existing.markFailed("CANCELLED", Instant.now());
            }
        }
        Payment p = Payment.create(member, purpose, amountHalalas, UUID.randomUUID().toString());
        p.setTargetTier(targetTier);
        payments.save(p);

        if (props.mockMode()) {
            String mockChargeId = "chg_mock_" + p.getReference().replace("-", "");
            p.attachCharge(mockChargeId);
            PaymentService svc = (self != null) ? self : this;
            svc.apply(new TapChargeDTO(mockChargeId, BigDecimal.valueOf(amountHalalas, 2), p.getCurrency(),
                    "CAPTURED", null, null));
            return new PaymentCheckoutDTO(p.getReference(), p.getStatus().name(), null);
        }

        TapChargeDTO charge = tap.createCharge(p, member);
        p.attachCharge(charge.id());
        return new PaymentCheckoutDTO(p.getReference(), p.getStatus().name(), charge.transaction().url());
    }

    /** Records a corporate/member bank transfer reference pending staff verification. */
    @Transactional
    public BankTransferPaymentDTO submitBankTransfer(Member member, Payment.Purpose purpose, int amountHalalas,
                                                     String bankTransferReference, String note,
                                                     MembershipTier targetTier) {
        member = lockAndRefresh(member);
        for (Payment existing : payments.findByMemberAndStatus(member, Payment.Status.INITIATED)) {
            if (entityManager != null) {
                entityManager.refresh(existing);
            }
            if (existing.getStatus() == Payment.Status.INITIATED) {
                existing.markFailed("REPLACED", Instant.now());
            }
        }
        Payment p = Payment.createBankTransfer(
                member, purpose, amountHalalas, UUID.randomUUID().toString(),
                bankTransferReference, note, targetTier);
        Payment saved = payments.save(p);
        return BankTransferPaymentDTO.of(saved);
    }

    /** Staff reconciles a bank transfer receipt and triggers membership activation/renewal/upgrade. */
    @Transactional
    public BankTransferPaymentDTO confirmBankTransfer(UUID paymentId) {
        Payment p = payments.findByIdForUpdate(paymentId).orElseThrow();
        if (p.getPaymentMethod() != Payment.PaymentMethod.BANK_TRANSFER) {
            throw new IllegalArgumentException("Payment is not a bank transfer");
        }
        if (p.getStatus() != Payment.Status.INITIATED) {
            throw new IllegalStateException("Bank transfer is already in status " + p.getStatus());
        }
        Instant now = Instant.now();
        if (p.markCaptured("BANK_VERIFIED", now)) {
            applyMembershipCapture(p, p.getReference(), now);
        }
        return BankTransferPaymentDTO.of(p);
    }

    @Transactional
    public BankTransferPaymentDTO rejectBankTransfer(UUID paymentId) {
        Payment p = payments.findByIdForUpdate(paymentId).orElseThrow();
        if (p.getPaymentMethod() != Payment.PaymentMethod.BANK_TRANSFER) {
            throw new IllegalArgumentException("Payment is not a bank transfer");
        }
        if (p.getStatus() != Payment.Status.INITIATED) {
            throw new IllegalStateException("Bank transfer is already in status " + p.getStatus());
        }
        p.markFailed("BANK_REJECTED", Instant.now());
        return BankTransferPaymentDTO.of(p);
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
        Member m = lockAndRefresh(p.getMember());
        if (m.getStatus() == Member.Status.SUSPENDED) {
            log.warn("Tap charge {} captured for suspended member", chargeId);
            return;
        }
        if (p.getPurpose() == Payment.Purpose.UPGRADE) {
            if (hasNewerCapturedUpgrade(m, p)) {
                log.warn("Skipping stale upgrade capture {} for member {} because a newer upgrade was already captured",
                        chargeId, m.getId());
                return;
            }
            if (p.getTargetTier() != null) {
                m.setTier(p.getTargetTier());
                MembershipService.scheduleAmbassadorWelcomePost(m);
            }
            bus.publish(new MemberRenewedEvent(m.getId(), m.getExpiresAt(), now));
        } else if (m.getStatus() == Member.Status.PENDING_PAYMENT
                || (p.getPurpose() == Payment.Purpose.JOIN
                    && (m.getStatus() == Member.Status.EXPIRED || m.getStatus() == Member.Status.GRACE_PERIOD))) {
            m.activate(now);
            MembershipService.scheduleAmbassadorWelcomePost(m);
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

    private Member lockAndRefresh(Member member) {
        if (members != null && member.getId() != null) {
            if (entityManager != null) {
                entityManager.flush();
            }
            member = members.findByIdForUpdate(member.getId()).orElse(member);
            if (entityManager != null) {
                entityManager.refresh(member);
            }
        }
        return member;
    }

    private boolean hasNewerCapturedUpgrade(Member m, Payment current) {
        long currentOrder = current.getRequestOrder();
        if (currentOrder <= 0) {
            return false;
        }
        return payments.findByMemberAndStatus(m, Payment.Status.CAPTURED).stream()
                .anyMatch(other -> other.getPurpose() == Payment.Purpose.UPGRADE
                        && !other.getReference().equals(current.getReference())
                        && other.getRequestOrder() > currentOrder);
    }
}
