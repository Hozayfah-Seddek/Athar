package sa.cx.athar.model;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MemberStateMachineTest {

    private final Instant now = Instant.parse("2026-01-01T00:00:00Z");

    @Test
    void activateThenRenewExtendsFromCurrentExpiry() {
        Member m = new Member();
        m.activate(now);
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getExpiresAt()).isEqualTo(now.plus(Member.TERM));

        m.renew(now.plusSeconds(60));
        assertThat(m.getExpiresAt()).isEqualTo(now.plus(Member.TERM).plus(Member.TERM));
    }

    @Test
    void cannotActivateTwice() {
        Member m = new Member();
        m.activate(now);
        assertThatThrownBy(() -> m.activate(now)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void cannotRenewUnpaidApplication() {
        Member m = new Member();
        assertThatThrownBy(() -> m.renew(now)).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void expireMovesActiveToExpired() {
        Member m = new Member();
        m.activate(now);
        m.expire();
        assertThat(m.getStatus()).isEqualTo(Member.Status.EXPIRED);
        assertThat(m.getExpiresAt()).isEqualTo(now.plus(Member.TERM));
    }

    @Test
    void cannotExpireUnlessActive() {
        Member pending = new Member();
        assertThatThrownBy(pending::expire).isInstanceOf(IllegalStateException.class);

        Member expired = new Member();
        expired.activate(now);
        expired.expire();
        assertThatThrownBy(expired::expire).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void expiredMemberCanBeActivatedAgain() {
        Member m = new Member();
        m.activate(now);
        m.expire();
        Instant later = now.plus(Member.TERM).plusSeconds(1);
        m.activate(later);
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
        assertThat(m.getJoinedAt()).isEqualTo(now);
        assertThat(m.getExpiresAt()).isEqualTo(later.plus(Member.TERM));
    }

    @Test
    void suspendFromAnyNonSuspendedStatus() {
        Member pending = new Member();
        pending.suspend();
        assertThat(pending.getStatus()).isEqualTo(Member.Status.SUSPENDED);

        Member active = new Member();
        active.activate(now);
        active.suspend();
        assertThat(active.getStatus()).isEqualTo(Member.Status.SUSPENDED);

        Member expired = new Member();
        expired.activate(now);
        expired.expire();
        expired.suspend();
        assertThat(expired.getStatus()).isEqualTo(Member.Status.SUSPENDED);
    }

    @Test
    void cannotSuspendTwiceOrTransitionFromSuspended() {
        Member m = new Member();
        m.activate(now);
        m.suspend();
        assertThatThrownBy(m::suspend).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> m.activate(now)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> m.renew(now)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(m::expire).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void gracePeriodMemberCanRenewOrActivate() {
        Member m = new Member();
        m.activate(now);
        m.setStatus(Member.Status.GRACE_PERIOD);
        m.renew(now.plus(Member.TERM).plusSeconds(60));
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);

        Member lapsed = new Member();
        lapsed.setStatus(Member.Status.GRACE_PERIOD);
        lapsed.activate(now);
        assertThat(lapsed.getStatus()).isEqualTo(Member.Status.ACTIVE);
    }

    @Test
    void expireMovesGracePeriodToExpired() {
        Member m = new Member();
        m.activate(now);
        m.setStatus(Member.Status.GRACE_PERIOD);
        Instant previousExpiry = m.getExpiresAt();
        m.expire();
        assertThat(m.getStatus()).isEqualTo(Member.Status.EXPIRED);
        assertThat(m.getExpiresAt()).isEqualTo(previousExpiry);
    }

    @Test
    void approveMovesPendingReviewToPendingPayment_andRejectIsTerminal() {
        Member applicant = new Member();
        applicant.setStatus(Member.Status.PENDING_REVIEW);
        applicant.approve();
        assertThat(applicant.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);
        assertThatThrownBy(applicant::approve).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(applicant::reject).isInstanceOf(IllegalStateException.class);

        Member toReject = new Member();
        toReject.setStatus(Member.Status.PENDING_REVIEW);
        toReject.reject();
        assertThat(toReject.getStatus()).isEqualTo(Member.Status.REJECTED);
        assertThatThrownBy(toReject::approve).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(toReject::suspend).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> toReject.activate(now)).isInstanceOf(IllegalStateException.class);
    }
}
