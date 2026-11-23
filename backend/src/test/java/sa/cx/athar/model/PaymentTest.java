package sa.cx.athar.model;

import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PaymentTest {

    private final Instant t0 = Instant.parse("2026-01-01T00:00:00Z");
    private final Instant t1 = t0.plusSeconds(30);

    private Payment fresh() {
        Member m = new Member();
        m.setId(UUID.fromString("00000000-0000-0000-0000-000000000007"));
        return Payment.create(m, Payment.Purpose.JOIN, 15000, "ref-1");
    }

    @Test
    void newPaymentIsInitiatedInSarWithHalalasAmount() {
        Payment p = fresh();
        assertThat(p.getStatus()).isEqualTo(Payment.Status.INITIATED);
        assertThat(p.getCurrency()).isEqualTo("SAR");
        assertThat(p.getAmountHalalas()).isEqualTo(15000);
        assertThat(p.getPurpose()).isEqualTo(Payment.Purpose.JOIN);
        assertThat(p.getReference()).isEqualTo("ref-1");
        assertThat(p.getTapChargeId()).isNull();
    }

    @Test
    void rejectsNonPositiveAmounts() {
        Member m = new Member();
        assertThatThrownBy(() -> Payment.create(m, Payment.Purpose.JOIN, 0, "r"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> Payment.create(m, Payment.Purpose.JOIN, -1, "r"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void markCapturedReturnsTrueOnlyTheFirstTime() {
        Payment p = fresh();
        assertThat(p.markCaptured("CAPTURED", t0)).isTrue();
        assertThat(p.getStatus()).isEqualTo(Payment.Status.CAPTURED);
        assertThat(p.markCaptured("CAPTURED", t1)).isFalse();
        assertThat(p.getStatus()).isEqualTo(Payment.Status.CAPTURED);
    }

    @Test
    void failedPaymentCanStillBeCapturedLater_andThatCountsAsFirstCapture() {
        Payment p = fresh();
        p.markFailed("DECLINED", t0);
        assertThat(p.getStatus()).isEqualTo(Payment.Status.FAILED);
        assertThat(p.markCaptured("CAPTURED", t1)).isTrue();
        assertThat(p.getStatus()).isEqualTo(Payment.Status.CAPTURED);
    }

    @Test
    void failureNeverDowngradesACapture() {
        Payment p = fresh();
        p.markCaptured("CAPTURED", t0);
        p.markFailed("FAILED", t1);
        assertThat(p.getStatus()).isEqualTo(Payment.Status.CAPTURED);
    }

    @Test
    void gatewayStatusIsRecordedForAudit() {
        Payment p = fresh();
        p.markFailed("DECLINED", t0);
        assertThat(p.getGatewayStatus()).isEqualTo("DECLINED");
        assertThat(p.getUpdatedAt()).isEqualTo(t0);
    }

    @Test
    void attachChargeIsSetOnceOnly() {
        Payment p = fresh();
        p.attachCharge("chg_1");
        assertThat(p.getTapChargeId()).isEqualTo("chg_1");
        assertThatThrownBy(() -> p.attachCharge("chg_2")).isInstanceOf(IllegalStateException.class);
    }
}
