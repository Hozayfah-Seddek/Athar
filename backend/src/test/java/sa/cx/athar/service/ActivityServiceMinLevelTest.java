package sa.cx.athar.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.Activity;
import sa.cx.athar.model.Member;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.repository.MemberRepository;

import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ActivityServiceMinLevelTest {

    @Mock private ActivityRepository activities;
    @Mock private ActivityAttendanceRepository attendance;
    @Mock private MemberRepository members;
    @Mock private AtharEventBus bus;
    @InjectMocks private ActivityService service;

    @Test
    void levelForPoints_matchesDashboardScale() {
        assertThat(ActivityService.levelForPoints(0)).isEqualTo(1);
        assertThat(ActivityService.levelForPoints(49)).isEqualTo(1);
        assertThat(ActivityService.levelForPoints(50)).isEqualTo(2);
        assertThat(ActivityService.levelForPoints(149)).isEqualTo(2);
        assertThat(ActivityService.levelForPoints(150)).isEqualTo(3);
        assertThat(ActivityService.levelForPoints(299)).isEqualTo(3);
        assertThat(ActivityService.levelForPoints(300)).isEqualTo(4);
    }

    @Test
    void recordAttendance_rejectsMemberBelowMinLevel() {
        UUID actId = UUID.randomUUID();
        Activity act = new Activity();
        act.setId(actId);
        act.setMinLevel(3);

        Member member = new Member();
        member.setId(UUID.randomUUID());
        member.setMembershipNumber("ATH-00001001");
        member.setStatus(Member.Status.ACTIVE);
        member.setPoints(100); // level 2

        when(activities.findById(actId)).thenReturn(Optional.of(act));
        when(members.findByMembershipNumber("ATH-00001001")).thenReturn(Optional.of(member));
        when(attendance.existsByActivityIdAndMemberId(actId, member.getId())).thenReturn(false);

        assertThatThrownBy(() -> service.recordAttendance(actId, "ATH-00001001"))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("Minimum level required: 3");
        verifyNoInteractions(bus);
    }
}
