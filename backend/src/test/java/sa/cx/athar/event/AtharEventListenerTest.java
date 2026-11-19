package sa.cx.athar.event;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import sa.cx.athar.event.AtharEvent.CesEvaluatedEvent;
import sa.cx.athar.event.AtharEvent.EventAttendedEvent;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.model.Member;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.MemberRepository;

import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AtharEventListenerTest {

    private static final Instant NOW = Instant.parse("2026-01-01T00:00:00Z");

    private MemberRepository members;
    private ActivityAttendanceRepository attendance;
    private AtharEventListener listener;
    private Member member;

    @BeforeEach
    void setUp() {
        members = mock(MemberRepository.class);
        attendance = mock(ActivityAttendanceRepository.class);
        listener = new AtharEventListener(members, attendance);
        member = new Member();
        member.setId(7L);
        when(members.findById(7L)).thenReturn(Optional.of(member));
    }

    @Test
    void onJoin_awardsWelcomeBadge() {
        listener.onJoin(new MemberJoinedEvent(7L, "GOLD", NOW));
        assertThat(member.getBadges()).containsExactly("WELCOME");
    }

    @Test
    void onAttend_awardsPointsAndVolunteerBadge() {
        when(attendance.countByMemberId(7L)).thenReturn(1L);
        listener.onAttend(new EventAttendedEvent(7L, 3L, 10, true, NOW));
        assertThat(member.getPoints()).isEqualTo(10);
        assertThat(member.getBadges()).containsExactly("VOLUNTEER");
        assertThat(member.getBadges()).doesNotContain("ACTIVE_PARTICIPANT");
    }

    @Test
    void onAttend_awardsActiveParticipantAtThreshold() {
        when(attendance.countByMemberId(7L)).thenReturn(5L);
        listener.onAttend(new EventAttendedEvent(7L, 3L, 2, false, NOW));
        assertThat(member.getPoints()).isEqualTo(2);
        assertThat(member.getBadges()).containsExactly("ACTIVE_PARTICIPANT");
    }

    @Test
    void onAttend_doesNotAwardActiveParticipantBelowThreshold() {
        when(attendance.countByMemberId(7L)).thenReturn(4L);
        listener.onAttend(new EventAttendedEvent(7L, 3L, 2, false, NOW));
        assertThat(member.getBadges()).isEmpty();
    }

    @Test
    void onCes_awardsVoiceOfCustomerAndFivePoints() {
        listener.onCes(new CesEvaluatedEvent(99L, 7L, 6, NOW));
        assertThat(member.getPoints()).isEqualTo(AtharEventListener.CES_PULSE_POINTS);
        assertThat(member.getBadges()).containsExactly("VOICE_OF_CUSTOMER");
    }

    @Test
    void onCes_anonymousSurveyIsNoOp() {
        listener.onCes(new CesEvaluatedEvent(99L, null, 6, NOW));
        verifyNoInteractions(members, attendance);
        assertThat(member.getPoints()).isZero();
        assertThat(member.getBadges()).isEmpty();
    }
}
