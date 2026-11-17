package sa.cx.athar.model;

import org.junit.jupiter.api.Test;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MemberSuspensionTest {

    private final Instant now = Instant.parse("2026-01-01T00:00:00Z");

    @Test
    void reinstateRestoresActiveWhenStillValid() {
        Member m = new Member();
        m.activate(now);
        m.suspend();
        assertThat(m.getStatus()).isEqualTo(Member.Status.SUSPENDED);

        m.reinstate(now.plusSeconds(60));
        assertThat(m.getStatus()).isEqualTo(Member.Status.ACTIVE);
    }

    @Test
    void reinstateAfterExpiryDateGivesExpired() {
        Member m = new Member();
        m.activate(now);
        m.suspend();
        m.reinstate(now.plus(Member.TERM).plusSeconds(1));
        assertThat(m.getStatus()).isEqualTo(Member.Status.EXPIRED);
    }

    @Test
    void reinstateUnpaidApplicationGoesBackToPending() {
        Member m = new Member();
        m.suspend();
        m.reinstate(now);
        assertThat(m.getStatus()).isEqualTo(Member.Status.PENDING_PAYMENT);
    }

    @Test
    void cannotSuspendTwiceOrReinstateActive() {
        Member m = new Member();
        m.activate(now);
        assertThatThrownBy(() -> m.reinstate(now)).isInstanceOf(IllegalStateException.class);
        m.suspend();
        assertThatThrownBy(m::suspend).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void ticketTriageUpdatesStatusAndNote() {
        SupportTicket t = new SupportTicket();
        t.triage(SupportTicket.Status.IN_PROGRESS, "  تم التواصل  ", now);
        assertThat(t.getStatus()).isEqualTo(SupportTicket.Status.IN_PROGRESS);
        assertThat(t.getStaffNote()).isEqualTo("تم التواصل");
        assertThat(t.getUpdatedAt()).isEqualTo(now);

        t.triage(null, "", now);
        assertThat(t.getStatus()).isEqualTo(SupportTicket.Status.IN_PROGRESS);
        assertThat(t.getStaffNote()).isNull();
    }
}
