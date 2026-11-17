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
}
