package sa.cx.athar.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.ArgumentCaptor;
import sa.cx.athar.config.TapProperties;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.dto.TapChargeDTO;
import sa.cx.athar.event.AtharEvent;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.event.AtharEvent.MemberRenewedEvent;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.PaymentRepository;

import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class PaymentServiceTest {

    private static final Duration TERM = Duration.ofDays(365);
    private static final String CHG = "chg_TS01A1234567";

    private PaymentRepository payments;
    private TapClient tap;
    private AtharEventBus bus;
    private PaymentService service;

    @BeforeEach
    void setUp() {
        payments = Fixtures.inMemoryPayments();
        tap = mock(TapClient.class);
        bus = mock(AtharEventBus.class);
        service = serviceWith(false);
    }

    private PaymentService serviceWith(boolean mock) {
        return new PaymentService(payments, tap,
                new TapProperties(mock, mock ? null : "sk_test_x", "https://api.tap.company/v2",
                        "https://athar.example", "src_all"), bus);
    }

    private Payment pending(Member m, Payment.Purpose purpose, int halalas) {
        Payment p = Payment.create(m, purpose, halalas, "ref-" + m.getId() + "-" + purpose);
        p.attachCharge(CHG);
        payments.save(p);
        return p;
    }

    private Member joining() {
        return Fixtures.member(1, Member.Status.PENDING_PAYMENT, Fixtures.tier("GOLD", 15000));
    }

    private List<AtharEvent> events() {
        ArgumentCaptor<AtharEvent> c = ArgumentCaptor.forClass(AtharEvent.class);
        verify(bus, org.mockito.Mockito.atLeast(0)).publish(c.capture());
        return c.getAllValues();
    }

    // ---------- apply: CAPTURED ----------

    @Test
    void capturedJoin_activatesMember_for365Days_publishesOneJoinedEvent_marksPaymentCaptured() {
        Member m = joining();
        Payment p = pending(m, Payment.Purpose.JOIN, 15000);
        Instant before = Instant.now();

        Optional<PaymentService.Outcome> out = service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));

        Instant after = Instant.now();
        assertThat(out).contains(new PaymentService.Outcome(Payment.Purpose.JOIN, Payment.Status.CAPTURED));
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getJoinedAt()).isBetween(before, after);
        assertThat(m.getExpiresAt()).isBetween(before.plus(TERM), after.plus(TERM));
        assertThat(p.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(p.getGatewayStatus()).isEqualTo("CAPTURED");
        assertThat(events()).hasSize(1).first().isInstanceOfSatisfying(MemberJoinedEvent.class, e -> {
            assertThat(e.memberId()).isEqualTo(Fixtures.id(1));
            assertThat(e.tierCode()).isEqualTo("GOLD");
        });
    }

    @Test
    void replayedCapturedWebhook_isNoOp_noSecondEvent_expiryUnchanged() {
        Member m = joining();
        pending(m, Payment.Purpose.JOIN, 15000);
        service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));
        Instant expiry = m.getExpiresAt();
        Instant joined = m.getJoinedAt();

        for (int i = 0; i < 3; i++) {
            Optional<PaymentService.Outcome> again = service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));
            assertThat(again).contains(new PaymentService.Outcome(Payment.Purpose.JOIN, Payment.Status.CAPTURED));
        }

        assertThat(m.getExpiresAt()).isEqualTo(expiry);
        assertThat(m.getJoinedAt()).isEqualTo(joined);
        verify(bus, times(1)).publish(any());
    }

    @Test
    void start_cancelsExistingInitiatedPaymentsForSameMember() {
        Member m = joining();
        when(tap.createCharge(any(Payment.class), any(Member.class))).thenReturn(new TapChargeDTO(
                CHG, new java.math.BigDecimal("150.00"), "SAR", "INITIATED", null,
                new TapChargeDTO.Transaction("https://checkout.tap.company/pay/1", "1")));

        service.start(m, Payment.Purpose.JOIN);
        Payment first = payments.findByMemberAndStatus(m, Payment.Status.INITIATED).get(0);

        when(tap.createCharge(any(Payment.class), any(Member.class))).thenReturn(new TapChargeDTO(
                "chg_2", new java.math.BigDecimal("150.00"), "SAR", "INITIATED", null,
                new TapChargeDTO.Transaction("https://checkout.tap.company/pay/2", "2")));

        PaymentCheckoutDTO c2 = service.start(m, Payment.Purpose.JOIN);

        assertThat(first.getStatus()).isEqualTo(Payment.Status.FAILED);
        assertThat(first.getGatewayStatus()).isEqualTo("CANCELLED");
        List<Payment> activePending = payments.findByMemberAndStatus(m, Payment.Status.INITIATED);
        assertThat(activePending).hasSize(1);
        assertThat(activePending.get(0).getReference()).isEqualTo(c2.reference());
    }

    @Test
    void capturedRenewOnActiveMember_extendsFromCurrentExpiry_publishesRenewedEvent_notJoined() {
        Member m = Fixtures.member(2, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        Instant oldExpiry = Instant.now().plus(Duration.ofDays(30));
        m.setExpiresAt(oldExpiry);
        pending(m, Payment.Purpose.RENEW, 15000);

        service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));

        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getExpiresAt()).isEqualTo(oldExpiry.plus(TERM));
        assertThat(events()).hasSize(1).first().isInstanceOfSatisfying(MemberRenewedEvent.class, e -> {
            assertThat(e.memberId()).isEqualTo(Fixtures.id(2));
            assertThat(e.newExpiry()).isEqualTo(oldExpiry.plus(TERM));
        });
    }

    @Test
    void twoDistinctRenewalCharges_cumulativelyAdvanceExpiryAndPublishBothEvents() {
        Member m = Fixtures.member(2, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        Instant oldExpiry = Instant.now().plus(Duration.ofDays(30));
        m.setExpiresAt(oldExpiry);

        Payment p1 = Payment.create(m, Payment.Purpose.RENEW, 15000, "ref-1");
        p1.attachCharge("chg_1");
        payments.save(p1);

        Payment p2 = Payment.create(m, Payment.Purpose.RENEW, 15000, "ref-2");
        p2.attachCharge("chg_2");
        payments.save(p2);

        service.apply(Fixtures.charge("chg_1", "150.00", "SAR", "CAPTURED"));
        service.apply(Fixtures.charge("chg_2", "150.00", "SAR", "CAPTURED"));

        assertThat(p1.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(p2.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(m.getExpiresAt()).isEqualTo(oldExpiry.plus(TERM).plus(TERM));
        assertThat(events()).hasSize(2);
    }

    @Test
    void capturedRenewOnExpiredMember_reactivatesFromNow() {
        Member m = Fixtures.member(3, Member.Status.EXPIRED, Fixtures.tier("GOLD", 15000));
        m.setExpiresAt(Instant.now().minus(Duration.ofDays(10)));
        pending(m, Payment.Purpose.RENEW, 15000);
        Instant before = Instant.now();

        service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));

        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getExpiresAt()).isBetween(before.plus(TERM), Instant.now().plus(TERM));
    }

    @Test
    void capturedRenewOnOverdueGracePeriodMember_restoresActiveAndExtendsFromNow() {
        Member m = Fixtures.member(33, Member.Status.GRACE_PERIOD, Fixtures.tier("GOLD", 15000));
        m.setExpiresAt(Instant.now().minus(Duration.ofDays(5)));
        pending(m, Payment.Purpose.RENEW, 15000);
        Instant before = Instant.now();

        Optional<PaymentService.Outcome> out = service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));

        assertThat(out).contains(new PaymentService.Outcome(Payment.Purpose.RENEW, Payment.Status.CAPTURED));
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getExpiresAt()).isBetween(before.plus(TERM), Instant.now().plus(TERM));
        assertThat(events()).hasSize(1).first().isInstanceOfSatisfying(MemberRenewedEvent.class, e -> {
            assertThat(e.memberId()).isEqualTo(Fixtures.id(33));
            assertThat(e.newExpiry()).isEqualTo(m.getExpiresAt());
        });
    }

    @Test
    void capturedJoinForPreviouslyExpiredMember_stillActivates() {
        Member m = Fixtures.member(4, Member.Status.EXPIRED, Fixtures.tier("GOLD", 15000));
        pending(m, Payment.Purpose.JOIN, 15000);
        service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
    }

    @Test
    void amountWithDifferentScaleStillMatches_150_equals_150_00() {
        Member m = joining();
        pending(m, Payment.Purpose.JOIN, 15000);
        service.apply(Fixtures.charge(CHG, "150", "SAR", "CAPTURED"));
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
    }

    // ---------- apply: failure statuses ----------

    @ParameterizedTest
    @ValueSource(strings = {"FAILED", "DECLINED", "CANCELLED", "ABANDONED", "TIMEDOUT", "RESTRICTED", "VOID"})
    void terminalFailureStatuses_markPaymentFailed_leaveMemberPending_noEvents(String status) {
        Member m = joining();
        Payment p = pending(m, Payment.Purpose.JOIN, 15000);

        Optional<PaymentService.Outcome> out = service.apply(Fixtures.charge(CHG, "150.00", "SAR", status));

        assertThat(out).contains(new PaymentService.Outcome(Payment.Purpose.JOIN, Payment.Status.FAILED));
        assertThat(p.getStatus()).isEqualTo(Payment.Status.FAILED);
        assertThat(p.getGatewayStatus()).isEqualTo(status);
        assertThat(m.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);
        assertThat(m.getExpiresAt()).isNull();
        assertThat(m.getJoinedAt()).isNull();
        verify(bus, never()).publish(any());
    }

    @ParameterizedTest
    @ValueSource(strings = {"INITIATED", "IN_PROGRESS", "UNKNOWN", "SOMETHING_TAP_ADDS_LATER", ""})
    void nonTerminalOrUnknownStatuses_changeNothing(String status) {
        Member m = joining();
        Payment p = pending(m, Payment.Purpose.JOIN, 15000);

        Optional<PaymentService.Outcome> out = service.apply(Fixtures.charge(CHG, "150.00", "SAR", status));

        assertThat(out).contains(new PaymentService.Outcome(Payment.Purpose.JOIN, Payment.Status.INITIATED));
        assertThat(p.getStatus()).isEqualTo(Payment.Status.INITIATED);
        assertThat(m.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);
        verify(bus, never()).publish(any());
    }

    @Test
    void nullStatusIsTreatedAsNonTerminal() {
        Member m = joining();
        pending(m, Payment.Purpose.JOIN, 15000);
        TapChargeDTO c = new TapChargeDTO(CHG, new java.math.BigDecimal("150.00"), "SAR", null, null, null);
        assertThat(service.apply(c)).isPresent();
        assertThat(m.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);
    }

    @Test
    void failedPaymentCanLaterBeCaptured_memberThenActivates() {
        Member m = joining();
        Payment p = pending(m, Payment.Purpose.JOIN, 15000);
        service.apply(Fixtures.charge(CHG, "150.00", "SAR", "DECLINED"));
        assertThat(p.getStatus()).isEqualTo(Payment.Status.FAILED);

        service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));

        assertThat(p.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        verify(bus, times(1)).publish(any(MemberJoinedEvent.class));
    }

    @Test
    void lateFailureAfterCapture_neverDowngradesPaymentOrMember() {
        Member m = joining();
        Payment p = pending(m, Payment.Purpose.JOIN, 15000);
        service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));

        Optional<PaymentService.Outcome> out = service.apply(Fixtures.charge(CHG, "150.00", "SAR", "FAILED"));

        assertThat(out).contains(new PaymentService.Outcome(Payment.Purpose.JOIN, Payment.Status.CAPTURED));
        assertThat(p.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
    }

    // ---------- apply: integrity ----------

    @ParameterizedTest
    @ValueSource(strings = {"149.99", "1.50", "150.01", "15000", "0.00", "-150.00"})
    void amountMismatch_isRejected_andChangesNothing(String amount) {
        Member m = joining();
        Payment p = pending(m, Payment.Purpose.JOIN, 15000);
        TapChargeDTO charge = Fixtures.charge(CHG, amount, "SAR", "CAPTURED");

        assertThatThrownBy(() -> service.apply(charge))
                .isInstanceOf(SecurityException.class);

        assertThat(p.getStatus()).isEqualTo(Payment.Status.INITIATED);
        assertThat(m.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);
        verify(bus, never()).publish(any());
    }

    @Test
    void currencyMismatch_isRejected() {
        Member m = joining();
        pending(m, Payment.Purpose.JOIN, 15000);
        TapChargeDTO charge = Fixtures.charge(CHG, "150.00", "USD", "CAPTURED");
        assertThatThrownBy(() -> service.apply(charge))
                .isInstanceOf(SecurityException.class);
        assertThat(m.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);
    }

    @Test
    void integrityIsCheckedForFailureStatusesToo_soAForgedFailureCannotCancelARealPayment() {
        Member m = joining();
        Payment p = pending(m, Payment.Purpose.JOIN, 15000);
        TapChargeDTO charge = Fixtures.charge(CHG, "1.00", "SAR", "FAILED");
        assertThatThrownBy(() -> service.apply(charge))
                .isInstanceOf(SecurityException.class);
        assertThat(p.getStatus()).isEqualTo(Payment.Status.INITIATED);
    }

    @Test
    void transactionReferenceMismatchIsRejected() {
        Member m = joining();
        pending(m, Payment.Purpose.JOIN, 15000);
        TapChargeDTO charge = new TapChargeDTO(CHG, new java.math.BigDecimal("150.00"), "SAR", "CAPTURED",
                new TapChargeDTO.Reference("ref-WRONG", null, "GW1", "PAY1"), null);

        assertThatThrownBy(() -> service.apply(charge))
                .isInstanceOf(SecurityException.class);
    }

    @Test
    void nullAmountOrCurrencyIsRejected() {
        Member m = joining();
        pending(m, Payment.Purpose.JOIN, 15000);
        TapChargeDTO nullAmount = new TapChargeDTO(CHG, null, "SAR", "CAPTURED", null, null);
        assertThatThrownBy(() -> service.apply(nullAmount))
                .isInstanceOf(SecurityException.class);
        TapChargeDTO nullCurrency = new TapChargeDTO(CHG, new java.math.BigDecimal("150"), null,
                "CAPTURED", null, null);
        assertThatThrownBy(() -> service.apply(nullCurrency))
                .isInstanceOf(SecurityException.class);
    }

    @Test
    void unknownCharge_isIgnoredWithoutException_soTapStopsRetrying() {
        Member m = joining();
        pending(m, Payment.Purpose.JOIN, 15000);
        TapChargeDTO charge = Fixtures.charge("chg_NOT_OURS", "150.00", "SAR", "CAPTURED");

        Optional<PaymentService.Outcome> out = service.apply(charge);

        assertThat(out).isEmpty();
        assertThat(m.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);
        verify(bus, never()).publish(any());
    }

    @Test
    void missingChargeIdIsRejected() {
        TapChargeDTO nullId = Fixtures.charge(null, "150.00", "SAR", "CAPTURED");
        assertThatThrownBy(() -> service.apply(nullId))
                .isInstanceOf(IllegalArgumentException.class);
        TapChargeDTO blankId = Fixtures.charge("  ", "150.00", "SAR", "CAPTURED");
        assertThatThrownBy(() -> service.apply(blankId))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void capturedForSuspendedMember_recordsPaymentButNeverReactivates_andDoesNotThrow() {
        // Money was taken but staff suspended the member meanwhile: keep the member suspended, keep the audit row,
        // and return normally so Tap does not retry the webhook forever.
        Member m = Fixtures.member(9, Member.Status.SUSPENDED, Fixtures.tier("GOLD", 15000));
        Payment p = pending(m, Payment.Purpose.RENEW, 15000);

        Optional<PaymentService.Outcome> out = service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));

        assertThat(out).contains(new PaymentService.Outcome(Payment.Purpose.RENEW, Payment.Status.CAPTURED));
        assertThat(p.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(m.getStatus()).isEqualTo(Member.Status.SUSPENDED);
        assertThat(m.getExpiresAt()).isNull();
        verify(bus, never()).publish(any());
    }

    @Test
    void capturedJoinForAlreadyActiveMember_renewsMembershipAndExtendsExpiry() {
        Member m = Fixtures.member(10, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        Instant expiry = Instant.now().plus(Duration.ofDays(100));
        m.setExpiresAt(expiry);
        Payment p = pending(m, Payment.Purpose.JOIN, 15000);

        service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));

        assertThat(p.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(m.getExpiresAt()).isEqualTo(expiry.plus(TERM));
        assertThat(events()).hasSize(1).first().isInstanceOfSatisfying(MemberRenewedEvent.class, e -> {
            assertThat(e.memberId()).isEqualTo(Fixtures.id(10));
            assertThat(e.newExpiry()).isEqualTo(expiry.plus(TERM));
        });
    }

    @Test
    void lateCaptureOfCancelledPayment_afterSecondStart_creditsMembershipTerm() {
        Member m = joining();
        when(tap.createCharge(any(Payment.class), any(Member.class))).thenReturn(new TapChargeDTO(
                CHG, new BigDecimal("150.00"), "SAR", "INITIATED", null,
                new TapChargeDTO.Transaction("https://checkout.tap.company/pay/1", "1")));

        service.start(m, Payment.Purpose.JOIN);
        Payment first = payments.findByMemberAndStatus(m, Payment.Status.INITIATED).get(0);

        when(tap.createCharge(any(Payment.class), any(Member.class))).thenReturn(new TapChargeDTO(
                "chg_2", new BigDecimal("150.00"), "SAR", "INITIATED", null,
                new TapChargeDTO.Transaction("https://checkout.tap.company/pay/2", "2")));

        service.start(m, Payment.Purpose.JOIN);
        Payment second = payments.findByMemberAndStatus(m, Payment.Status.INITIATED).get(0);
        assertThat(first.getStatus()).isEqualTo(Payment.Status.FAILED);

        // First charge captured late -> member activates (first 365 days)
        Instant before = Instant.now();
        service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));
        assertThat(first.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        Instant firstExpiry = m.getExpiresAt();
        assertThat(firstExpiry).isBetween(before.plus(TERM), Instant.now().plus(TERM));

        // Second charge also paid -> member renewed from previous expiry (+365 days)
        service.apply(Fixtures.charge("chg_2", "150.00", "SAR", "CAPTURED"));
        assertThat(second.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(m.getExpiresAt()).isEqualTo(firstExpiry.plus(TERM));

        // Replay of either charge is a no-op
        service.apply(Fixtures.charge(CHG, "150.00", "SAR", "CAPTURED"));
        service.apply(Fixtures.charge("chg_2", "150.00", "SAR", "CAPTURED"));
        assertThat(m.getExpiresAt()).isEqualTo(firstExpiry.plus(TERM));
    }

    @Test
    void olderCheaperPaymentCapturedAfterHigherTierActivated_doesNotExtendHigherTierMembership() {
        // Member upgraded to higher tier (PLATINUM, 500 SAR) and is active
        Member m = Fixtures.member(11, Member.Status.ACTIVE, Fixtures.tier("PLATINUM", 50000));
        Instant expiry = Instant.now().plus(Duration.ofDays(200));
        m.setExpiresAt(expiry);

        // An older payment created for a cheaper tier (e.g. SILVER, 50 SAR)
        Payment olderCheaperPayment = pending(m, Payment.Purpose.JOIN, 5000);

        service.apply(Fixtures.charge(CHG, "50.00", "SAR", "CAPTURED"));

        assertThat(olderCheaperPayment.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(m.getExpiresAt()).isEqualTo(expiry);
        verify(bus, never()).publish(any(MemberRenewedEvent.class));
    }

    @Test
    void pendingMemberCaptured_whenTierFeeWasUpdated_stillActivatesMember() {
        // Member was quoted 120 SAR when checkout was initiated
        Member m = Fixtures.member(12, Member.Status.PENDING_PAYMENT, Fixtures.tier("GOLD", 15000));
        Payment p = pending(m, Payment.Purpose.JOIN, 12000);

        // Admin subsequently raised tier fee to 150 SAR (15000 halalas)
        // Captured payment of 120 SAR must still activate the pending member
        service.apply(Fixtures.charge(CHG, "120.00", "SAR", "CAPTURED"));

        assertThat(p.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getExpiresAt()).isNotNull();
        verify(bus, times(1)).publish(any(MemberJoinedEvent.class));
    }

    // ---------- start ----------

    @Test
    void startLive_createsInitiatedPaymentForTierFee_callsTap_returnsCheckoutUrl() {
        Member m = joining();
        when(tap.createCharge(any(Payment.class), any(Member.class))).thenReturn(new TapChargeDTO(
                CHG, new java.math.BigDecimal("150.00"), "SAR", "INITIATED", null,
                new TapChargeDTO.Transaction("https://checkout.tap.company/v2/gosecure/abc", "1")));

        PaymentCheckoutDTO dto = service.start(m, Payment.Purpose.JOIN);

        ArgumentCaptor<Payment> sent = ArgumentCaptor.forClass(Payment.class);
        verify(tap).createCharge(sent.capture(), any(Member.class));
        Payment p = sent.getValue();
        assertThat(p.getAmountHalalas()).isEqualTo(15000);
        assertThat(p.getPurpose()).isEqualTo(Payment.Purpose.JOIN);
        assertThat(p.getMember()).isSameAs(m);
        assertThat(p.getReference()).isNotBlank().hasSizeLessThanOrEqualTo(64);
        assertThat(p.getTapChargeId()).isEqualTo(CHG);
        assertThat(p.getStatus()).isEqualTo(Payment.Status.INITIATED);
        assertThat(dto.reference()).isEqualTo(p.getReference());
        assertThat(dto.status()).isEqualTo("INITIATED");
        assertThat(dto.checkoutUrl()).isEqualTo("https://checkout.tap.company/v2/gosecure/abc");
        assertThat(m.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT); // not active until Tap says CAPTURED
        verify(bus, never()).publish(any());
    }

    @Test
    void startLive_referencesAreUniquePerCall() {
        Member m = joining();
        when(tap.createCharge(any(Payment.class), any(Member.class))).thenAnswer(inv -> new TapChargeDTO(
                "chg_" + System.nanoTime(), new java.math.BigDecimal("150.00"), "SAR", "INITIATED", null,
                new TapChargeDTO.Transaction("https://x", "1")));
        String a = service.start(m, Payment.Purpose.JOIN).reference();
        String b = service.start(m, Payment.Purpose.JOIN).reference();
        assertThat(a).isNotEqualTo(b);
    }

    @Test
    void startLive_gatewayFailurePropagates_soTheTransactionRollsBack() {
        Member m = joining();
        when(tap.createCharge(any(Payment.class), any(Member.class))).thenThrow(new PaymentGatewayException("Tap returned 500"));
        assertThatThrownBy(() -> service.start(m, Payment.Purpose.JOIN)).isInstanceOf(PaymentGatewayException.class);
    }

    @Test
    void startRefusesZeroFeeTier_neverAsksTapToChargeNothing() {
        Member m = Fixtures.member(1, Member.Status.PENDING_PAYMENT, Fixtures.tier("FREE", 0));
        assertThatThrownBy(() -> service.start(m, Payment.Purpose.JOIN)).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(tap);
    }

    @Test
    void startRefusesElectronicCheckout_whenBankTransferIsPendingReview() {
        Member m = joining();
        service.submitBankTransfer(m, Payment.Purpose.JOIN, 15000, "SA-TRF-2026-9999", "Rajhi", null);
        assertThatThrownBy(() -> service.start(m, Payment.Purpose.JOIN))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("bank transfer is pending review");
        verifyNoInteractions(tap);
    }

    @Test
    void startMock_neverCallsTap_capturesThroughSameApplyPath_activatesImmediately_noCheckoutUrl() {
        PaymentService mock = serviceWith(true);
        Member m = joining();
        Instant before = Instant.now();

        PaymentCheckoutDTO dto = mock.start(m, Payment.Purpose.JOIN);

        verifyNoInteractions(tap);
        assertThat(dto.checkoutUrl()).isNull();
        assertThat(dto.status()).isEqualTo("CAPTURED");
        assertThat(dto.reference()).isNotBlank();
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getExpiresAt()).isBetween(before.plus(TERM), Instant.now().plus(TERM));
        verify(bus, times(1)).publish(any(MemberJoinedEvent.class));
    }

    @Test
    void startMock_renewal_extendsMembershipAndPublishesRenewed() {
        PaymentService mock = serviceWith(true);
        Member m = Fixtures.member(2, Member.Status.ACTIVE, Fixtures.tier("GOLD", 15000));
        Instant old = Instant.now().plus(Duration.ofDays(20));
        m.setExpiresAt(old);

        PaymentCheckoutDTO dto = mock.start(m, Payment.Purpose.RENEW);

        assertThat(dto.status()).isEqualTo("CAPTURED");
        assertThat(m.getExpiresAt()).isEqualTo(old.plus(TERM));
        verify(bus, times(1)).publish(any(MemberRenewedEvent.class));
    }

    @Test
    void lateLowerTierUpgradeCapture_afterNewerHigherTierUpgrade_doesNotDowngradeTier() {
        Member m = Fixtures.member(88, Member.Status.ACTIVE, Fixtures.tier("AFFILIATE", 25000));
        MembershipTier amb75 = Fixtures.tier("AMBASSADOR", 75000);
        MembershipTier vip100 = Fixtures.tier("VIP", 100000);

        when(tap.createCharge(any(Payment.class), any(Member.class)))
                .thenReturn(new TapChargeDTO("chg_u75", new BigDecimal("500.00"), "SAR", "INITIATED", null,
                        new TapChargeDTO.Transaction("https://checkout.tap/u75", "1")))
                .thenReturn(new TapChargeDTO("chg_u100", new BigDecimal("750.00"), "SAR", "INITIATED", null,
                        new TapChargeDTO.Transaction("https://checkout.tap/u100", "2")));

        service.start(m, Payment.Purpose.UPGRADE, 50000, amb75);
        Payment earlier75 = payments.findByTapChargeId("chg_u75").orElseThrow();
        service.start(m, Payment.Purpose.UPGRADE, 75000, vip100);
        assertThat(earlier75.getStatus()).isEqualTo(Payment.Status.FAILED);

        // Newer 100000-tier upgrade captures first
        service.apply(Fixtures.charge("chg_u100", "750.00", "SAR", "CAPTURED"));
        assertThat(m.getTier().getAnnualFeeHalalas()).isEqualTo(100000);

        // Stale late webhook for superseded 75000-tier upgrade arrives afterwards -> must NOT downgrade
        service.apply(Fixtures.charge("chg_u75", "500.00", "SAR", "CAPTURED"));
        assertThat(m.getTier().getCode()).isEqualTo("VIP");
        assertThat(m.getTier().getAnnualFeeHalalas()).isEqualTo(100000);
    }

    @Test
    void validUpgradeCapture_stillAssignsTargetTier_whenAdminEditsTierFeesBeforeCapture() {
        MembershipTier affiliate = Fixtures.tier("AFFILIATE", 25000);
        MembershipTier ambassador = Fixtures.tier("AMBASSADOR", 75000);
        Member m = Fixtures.member(90, Member.Status.ACTIVE, affiliate);

        when(tap.createCharge(any(Payment.class), any(Member.class)))
                .thenReturn(new TapChargeDTO("chg_valid_upg", new BigDecimal("500.00"), "SAR", "INITIATED", null,
                        new TapChargeDTO.Transaction("https://checkout.tap/valid_upg", "1")));

        service.start(m, Payment.Purpose.UPGRADE, 50000, ambassador);

        // Admin edits tier prices before payment capture (ambassador fee now <= affiliate fee)
        ambassador.setAnnualFeeHalalas(20000);

        service.apply(Fixtures.charge("chg_valid_upg", "500.00", "SAR", "CAPTURED"));

        assertThat(m.getTier().getCode()).isEqualTo("AMBASSADOR");
        assertThat(m.getWelcomePostStatus()).isEqualTo(Member.WelcomePostStatus.SCHEDULED);
    }

    @Test
    void lateCaptureOfOlderDeclinedUpgrade_afterNewerUpgradeCaptured_doesNotOverwriteNewerTier() {
        MembershipTier amb75 = Fixtures.tier("AMBASSADOR", 75000);
        MembershipTier vip100 = Fixtures.tier("VIP", 100000);
        Member m = Fixtures.member(91, Member.Status.ACTIVE, Fixtures.tier("AFFILIATE", 25000));

        when(tap.createCharge(any(Payment.class), any(Member.class)))
                .thenReturn(new TapChargeDTO("chg_dec75", new BigDecimal("500.00"), "SAR", "INITIATED", null,
                        new TapChargeDTO.Transaction("https://checkout.tap/dec75", "1")))
                .thenReturn(new TapChargeDTO("chg_ok100", new BigDecimal("750.00"), "SAR", "INITIATED", null,
                        new TapChargeDTO.Transaction("https://checkout.tap/ok100", "2")));

        service.start(m, Payment.Purpose.UPGRADE, 50000, amb75);
        Payment declined75 = payments.findByTapChargeId("chg_dec75").orElseThrow();
        service.apply(Fixtures.charge("chg_dec75", "500.00", "SAR", "DECLINED"));
        assertThat(declined75.getGatewayStatus()).isEqualTo("DECLINED");

        service.start(m, Payment.Purpose.UPGRADE, 75000, vip100);
        service.apply(Fixtures.charge("chg_ok100", "750.00", "SAR", "CAPTURED"));
        assertThat(m.getTier().getCode()).isEqualTo("VIP");

        // Late capture for the older DECLINED request must still be ignored
        service.apply(Fixtures.charge("chg_dec75", "500.00", "SAR", "CAPTURED"));
        assertThat(m.getTier().getCode()).isEqualTo("VIP");
        assertThat(m.getTier().getAnnualFeeHalalas()).isEqualTo(100000);
    }

    @Test
    void olderUpgradeCapturedLate_doesNotBlockNewerUpgradeCapture() {
        MembershipTier amb75 = Fixtures.tier("AMBASSADOR", 75000);
        MembershipTier vip100 = Fixtures.tier("VIP", 100000);
        MembershipTier exec120 = Fixtures.tier("EXEC", 120000);
        Member m = Fixtures.member(92, Member.Status.ACTIVE, Fixtures.tier("AFFILIATE", 25000));

        when(tap.createCharge(any(Payment.class), any(Member.class)))
                .thenReturn(new TapChargeDTO("chg_old1", new BigDecimal("500.00"), "SAR", "INITIATED", null,
                        new TapChargeDTO.Transaction("https://checkout.tap/old1", "1")))
                .thenReturn(new TapChargeDTO("chg_mid2", new BigDecimal("750.00"), "SAR", "INITIATED", null,
                        new TapChargeDTO.Transaction("https://checkout.tap/mid2", "2")))
                .thenReturn(new TapChargeDTO("chg_new3", new BigDecimal("950.00"), "SAR", "INITIATED", null,
                        new TapChargeDTO.Transaction("https://checkout.tap/new3", "3")));

        service.start(m, Payment.Purpose.UPGRADE, 50000, amb75);
        service.start(m, Payment.Purpose.UPGRADE, 75000, vip100);
        service.start(m, Payment.Purpose.UPGRADE, 95000, exec120);

        // Older request #1 captures first (so its updatedAt is later than #2's cancellation)
        service.apply(Fixtures.charge("chg_old1", "500.00", "SAR", "CAPTURED"));
        assertThat(m.getTier().getCode()).isEqualTo("AMBASSADOR");

        // Newer request #2 captures afterwards -> must NOT be blocked by older request #1
        service.apply(Fixtures.charge("chg_mid2", "750.00", "SAR", "CAPTURED"));
        assertThat(m.getTier().getCode()).isEqualTo("VIP");
        assertThat(m.getTier().getAnnualFeeHalalas()).isEqualTo(100000);
        assertThat(payments.findByTapChargeId("chg_mid2").orElseThrow().getRequestOrder())
                .isGreaterThan(payments.findByTapChargeId("chg_old1").orElseThrow().getRequestOrder());
    }

    @Test
    void capturedJoinForAmbassador_schedulesWelcomePostAtActivationTime() {
        Member m = Fixtures.member(89, Member.Status.PENDING_PAYMENT, Fixtures.tier("AMBASSADOR", 75000));
        assertThat(m.getWelcomePostStatus()).isEqualTo(Member.WelcomePostStatus.NOT_APPLICABLE);
        assertThat(m.getWelcomePostScheduledFor()).isNull();

        pending(m, Payment.Purpose.JOIN, 75000);
        service.apply(Fixtures.charge(CHG, "750.00", "SAR", "CAPTURED"));

        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getWelcomePostStatus()).isEqualTo(Member.WelcomePostStatus.SCHEDULED);
        assertThat(m.getWelcomePostScheduledFor()).isNotNull();
        assertThat(m.getWelcomePostScheduledFor().getDayOfWeek()).isEqualTo(DayOfWeek.THURSDAY);
    }

    @Test
    void twoArgStart_pricesFromLockedRefreshedMemberTier() {
        MemberRepository memberRepo = mock(MemberRepository.class);
        Member stale = Fixtures.member(93, Member.Status.ACTIVE, Fixtures.tier("AFFILIATE", 25000));
        Member refreshed = Fixtures.member(93, Member.Status.ACTIVE, Fixtures.tier("AMBASSADOR", 75000));
        when(memberRepo.findByIdForUpdate(stale.getId())).thenReturn(Optional.of(refreshed));
        when(tap.createCharge(any(Payment.class), any(Member.class))).thenReturn(new TapChargeDTO(
                "chg_refreshed_ren", new BigDecimal("750.00"), "SAR", "INITIATED", null,
                new TapChargeDTO.Transaction("https://checkout.tap/refreshed", "1")));

        PaymentService wired = new PaymentService(payments, memberRepo, tap,
                new TapProperties(false, "sk_test_x", "https://api.tap.company/v2", "https://athar.example", "src_all"),
                bus);
        wired.start(stale, Payment.Purpose.RENEW);

        Payment created = payments.findByTapChargeId("chg_refreshed_ren").orElseThrow();
        assertThat(created.getAmountHalalas()).isEqualTo(75000);
        assertThat(created.getMember()).isSameAs(refreshed);
    }
}
