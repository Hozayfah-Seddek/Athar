package sa.cx.athar.event;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import sa.cx.athar.event.AtharEvent.CesEvaluatedEvent;
import sa.cx.athar.event.AtharEvent.EventAttendedEvent;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.ReferralRedemption;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.ReferralRedemptionRepository;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class AtharEventListenerTest {

    private static final Instant NOW = Instant.parse("2026-01-01T00:00:00Z");
    private static final UUID MEMBER_ID = UUID.fromString("00000000-0000-0000-0000-000000000007");
    private static final UUID ACTIVITY_ID = UUID.fromString("00000000-0000-0000-0000-000000000003");
    private static final UUID EVAL_ID = UUID.fromString("00000000-0000-0000-0000-000000000099");

    private MemberRepository members;
    private ActivityAttendanceRepository attendance;
    private ReferralRedemptionRepository referralRedemptions;
    private AtharEventListener listener;
    private Member member;

    @BeforeEach
    void setUp() {
        members = mock(MemberRepository.class);
        attendance = mock(ActivityAttendanceRepository.class);
        referralRedemptions = mock(ReferralRedemptionRepository.class);
        listener = new AtharEventListener(members, attendance, referralRedemptions);
        member = new Member();
        member.setId(MEMBER_ID);
        when(members.findById(MEMBER_ID)).thenReturn(Optional.of(member));
    }

    @Test
    void onJoin_awardsWelcomeBadge() {
        listener.onJoin(new MemberJoinedEvent(MEMBER_ID, "GOLD", NOW));
        assertThat(member.getBadges()).containsExactly("WELCOME");
    }

    @Test
    void onAttend_awardsPointsAndVolunteerBadge() {
        when(attendance.countByMemberId(MEMBER_ID)).thenReturn(1L);
        listener.onAttend(new EventAttendedEvent(MEMBER_ID, ACTIVITY_ID, 10, true, NOW));
        assertThat(member.getPoints()).isEqualTo(10);
        assertThat(member.getBadges()).containsExactly("VOLUNTEER");
        assertThat(member.getBadges()).doesNotContain("ACTIVE_PARTICIPANT");
    }

    @Test
    void onAttend_awardsActiveParticipantAtThreshold() {
        when(attendance.countByMemberId(MEMBER_ID)).thenReturn(5L);
        listener.onAttend(new EventAttendedEvent(MEMBER_ID, ACTIVITY_ID, 2, false, NOW));
        assertThat(member.getPoints()).isEqualTo(2);
        assertThat(member.getBadges()).containsExactly("ACTIVE_PARTICIPANT");
    }

    @Test
    void onAttend_doesNotAwardActiveParticipantBelowThreshold() {
        when(attendance.countByMemberId(MEMBER_ID)).thenReturn(4L);
        listener.onAttend(new EventAttendedEvent(MEMBER_ID, ACTIVITY_ID, 2, false, NOW));
        assertThat(member.getBadges()).isEmpty();
    }

    @Test
    void onCes_awardsVoiceOfCustomerAndFivePoints() {
        listener.onCes(new CesEvaluatedEvent(EVAL_ID, MEMBER_ID, 6, NOW));
        assertThat(member.getPoints()).isEqualTo(AtharEventListener.CES_PULSE_POINTS);
        assertThat(member.getBadges()).containsExactly("VOICE_OF_CUSTOMER");
    }

    @Test
    void onCes_anonymousSurveyIsNoOp() {
        listener.onCes(new CesEvaluatedEvent(EVAL_ID, null, 6, NOW));
        verifyNoInteractions(members, attendance);
        assertThat(member.getPoints()).isZero();
        assertThat(member.getBadges()).isEmpty();
    }

    @Test
    void onJoin_awardsReferralPointsIdempotently() {
        Member referrer = new Member();
        referrer.setId(UUID.fromString("00000000-0000-0000-0000-000000000010"));
        ReferralRedemption redemption = new ReferralRedemption();
        redemption.setReferrer(referrer);
        redemption.setReferred(member);
        redemption.setPointsAwarded(0);
        when(referralRedemptions.findByReferredId(MEMBER_ID)).thenReturn(Optional.of(redemption));

        listener.onJoin(new MemberJoinedEvent(MEMBER_ID, "AFFILIATE", NOW));
        assertThat(referrer.getPoints()).isEqualTo(AtharEventListener.REFERRAL_REWARD_POINTS);
        assertThat(redemption.getPointsAwarded()).isEqualTo(AtharEventListener.REFERRAL_REWARD_POINTS);

        listener.onJoin(new MemberJoinedEvent(MEMBER_ID, "AFFILIATE", NOW));
        assertThat(referrer.getPoints()).isEqualTo(AtharEventListener.REFERRAL_REWARD_POINTS);
    }
}
