package sa.cx.athar.event;

import lombok.RequiredArgsConstructor;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import sa.cx.athar.event.AtharEvent.CesEvaluatedEvent;
import sa.cx.athar.event.AtharEvent.EventAttendedEvent;
import sa.cx.athar.event.AtharEvent.MemberJoinedEvent;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.ReferralRedemptionRepository;

/**
 * Gamification runs inside the publisher's transaction (points + badges commit atomically with the fact).
 * KPI cache eviction lives on {@link sa.cx.athar.service.KpiService} (post-commit).
 */
@Component
@RequiredArgsConstructor
public class AtharEventListener {

    static final int CES_PULSE_POINTS = 5;
    static final int ACTIVE_PARTICIPANT_THRESHOLD = 5;
    static final int REFERRAL_REWARD_POINTS = 50;

    private final MemberRepository members;
    private final ActivityAttendanceRepository attendance;
    private final ReferralRedemptionRepository referralRedemptions;

    @EventListener
    public void onJoin(MemberJoinedEvent e) {
        members.findById(e.memberId()).ifPresent(m -> m.getBadges().add("WELCOME"));
        referralRedemptions.findByReferredId(e.memberId()).ifPresent(r -> {
            if (r.getPointsAwarded() == 0 && r.getReferrer() != null) {
                r.getReferrer().addPoints(REFERRAL_REWARD_POINTS);
                r.setPointsAwarded(REFERRAL_REWARD_POINTS);
            }
        });
    }

    @EventListener
    public void onAttend(EventAttendedEvent e) {
        members.findById(e.memberId()).ifPresent(m -> {
            m.addPoints(e.points());
            if (e.volunteer()) m.getBadges().add("VOLUNTEER");
            if (attendance.countByMemberId(m.getId()) >= ACTIVE_PARTICIPANT_THRESHOLD) {
                m.getBadges().add("ACTIVE_PARTICIPANT");
            }
        });
    }

    @EventListener
    public void onCes(CesEvaluatedEvent e) {
        if (e.memberId() == null) return;
        members.findById(e.memberId()).ifPresent(m -> {
            m.addPoints(CES_PULSE_POINTS);
            m.getBadges().add("VOICE_OF_CUSTOMER");
        });
    }
}
