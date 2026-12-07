package sa.cx.athar.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import sa.cx.athar.dto.CesTouchpointDTO;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.repository.CESEvaluationRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.SupportTicketRepository;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.EnumSet;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class KpiServiceTest {

    private static final EnumSet<SupportTicket.Status> UNRESOLVED_STATUSES = EnumSet.of(
            SupportTicket.Status.OPEN,
            SupportTicket.Status.IN_PROGRESS,
            SupportTicket.Status.WAITING_FOR_MEMBER);

    private MemberRepository members;
    private CESEvaluationRepository ces;
    private SupportTicketRepository tickets;
    private AtomicReference<Instant> now;
    private KpiService service;

    @BeforeEach
    void setUp() {
        members = mock(MemberRepository.class);
        ces = mock(CESEvaluationRepository.class);
        tickets = mock(SupportTicketRepository.class);
        now = new AtomicReference<>(Instant.parse("2026-01-01T00:00:00Z"));
        Clock clock = new Clock() {
            @Override public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
            @Override public Clock withZone(java.time.ZoneId zone) { return this; }
            @Override public Instant instant() { return now.get(); }
        };
        service = new KpiService(members, ces, tickets,
                mock(ActivityRepository.class), mock(ActivityAttendanceRepository.class), clock);

        when(members.countByStatus(Member.Status.PENDING_PAYMENT)).thenReturn(0L);
        when(members.countByStatus(Member.Status.EXPIRED)).thenReturn(0L);
        when(ces.averageScoreSince(any())).thenReturn(6.5);
        when(ces.countByCreatedAtAfter(any())).thenReturn(2L);
        when(tickets.countByStatusIn(UNRESOLVED_STATUSES)).thenReturn(1L);
    }

    @Test
    void current_cachesSnapshotUntilEvicted() {
        when(members.countByStatus(Member.Status.ACTIVE)).thenReturn(10L, 12L);

        KpiSnapshotDTO first = service.current();
        KpiSnapshotDTO second = service.current();
        assertThat(first.activeMembers()).isEqualTo(10L);
        assertThat(second).isSameAs(first);
        verify(members, times(1)).countByStatus(Member.Status.ACTIVE);

        service.evict();
        KpiSnapshotDTO third = service.current();
        assertThat(third.activeMembers()).isEqualTo(12L);
        verify(members, times(2)).countByStatus(Member.Status.ACTIVE);
    }

    @Test
    void refresh_doesNotRestoreStaleSnapshotWhenEvictedMidQuery() {
        AtomicInteger calls = new AtomicInteger();
        when(members.countByStatus(Member.Status.ACTIVE)).thenAnswer(inv -> {
            if (calls.incrementAndGet() == 1) {
                service.evict();
                return 5L;
            }
            return 6L;
        });

        KpiSnapshotDTO stale = service.refresh();
        assertThat(stale.activeMembers()).isEqualTo(5L);

        KpiSnapshotDTO fresh = service.current();
        assertThat(fresh.activeMembers()).isEqualTo(6L);
        verify(members, times(2)).countByStatus(Member.Status.ACTIVE);
    }

    @Test
    void refresh_populatesRetentionAlertsAndTouchpointCes() {
        var touchpoints = List.of(
                new CesTouchpointDTO("ONBOARDING", 3.5, 4L),
                new CesTouchpointDTO("MEMBER_PORTAL", 6.5, 2L));
        when(members.countByStatus(Member.Status.GRACE_PERIOD)).thenReturn(2L);
        when(members.countByStatusAndRoleAndExpiresAtBetween(any(), any(), any(), any())).thenReturn(3L);
        when(members.countByStatusAndRoleAndPoints(Member.Status.ACTIVE, Member.Role.MEMBER, 0)).thenReturn(4L);
        when(ces.averageByTouchpointSince(any())).thenReturn(touchpoints);

        KpiSnapshotDTO snapshot = service.refresh();
        assertThat(snapshot.gracePeriodMembers()).isEqualTo(2L);
        assertThat(snapshot.expiringSoonMembers()).isEqualTo(3L);
        assertThat(snapshot.zeroPointsActiveMembers()).isEqualTo(4L);
        assertThat(snapshot.cesByTouchpoint()).containsExactlyElementsOf(touchpoints);
        assertThat(snapshot.openTickets()).isEqualTo(1L);
        verify(tickets).countByStatusIn(UNRESOLVED_STATUSES);
    }

    @Test
    void current_recomputesSnapshotAfterTtlExpires() {
        when(members.countByStatus(Member.Status.ACTIVE)).thenReturn(10L, 15L);

        KpiSnapshotDTO first = service.current();
        assertThat(first.activeMembers()).isEqualTo(10L);

        now.set(now.get().plusSeconds(61));
        KpiSnapshotDTO refreshed = service.current();
        assertThat(refreshed.activeMembers()).isEqualTo(15L);
        assertThat(refreshed).isNotSameAs(first);
        verify(members, times(2)).countByStatus(Member.Status.ACTIVE);
    }
}
