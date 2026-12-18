package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.dto.ActivityDTO;
import sa.cx.athar.event.AtharEvent.EventAttendedEvent;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Activity;
import sa.cx.athar.model.ActivityAttendance;
import sa.cx.athar.model.Member;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.repository.MemberRepository;

import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class ActivityService {

    private final ActivityRepository activities;
    private final ActivityAttendanceRepository attendance;
    private final MemberRepository members;
    private final AtharEventBus bus;

    @Transactional
    public Activity create(ActivityDTO dto) {
        Activity a = new Activity();
        a.setTitleAr(dto.titleAr());
        a.setType(dto.type());
        a.setStartsAt(dto.startsAt());
        a.setPoints(dto.points());
        a.setMinLevel(dto.minLevel() != null ? dto.minLevel() : 1);
        a.setCheckinToken(CheckInCodeService.generateToken());
        return activities.save(a);
    }

    /** Idempotent check-in: scanning the same badge twice awards points once. */
    @Transactional
    public void recordAttendance(UUID activityId, String membershipNumber) {
        Activity activity = activities.findById(activityId).orElseThrow();
        Member member = members.findByMembershipNumber(membershipNumber)
                .filter(m -> m.getStatus() == Member.Status.ACTIVE)
                .orElseThrow(() -> new IllegalArgumentException("No active member " + membershipNumber));
        if (attendance.existsByActivityIdAndMemberId(activityId, member.getId())) return;
        int required = Math.max(1, activity.getMinLevel());
        if (levelForPoints(member.getPoints()) < required) {
            throw new IllegalStateException("Minimum level required: " + required);
        }

        ActivityAttendance row = new ActivityAttendance();
        row.setActivity(activity);
        row.setMember(member);
        attendance.saveAndFlush(row);
        bus.publish(new EventAttendedEvent(member.getId(), activityId, activity.getPoints(),
                activity.getType() == Activity.Type.VOLUNTEER, Instant.now()));
    }

    /** Matches the 4-tier impact level scale shown on the member dashboard. */
    public static int levelForPoints(int points) {
        if (points >= 300) return 4;
        if (points >= 150) return 3;
        if (points >= 50) return 2;
        return 1;
    }
}
