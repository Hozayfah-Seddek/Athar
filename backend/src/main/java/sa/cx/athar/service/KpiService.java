package sa.cx.athar.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.event.AtharEvent;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.repository.CESEvaluationRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.SupportTicketRepository;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Executive KPI snapshot. The cache is evicted post-commit on every domain event and after staff
 * actions, and recomputed lazily on the next read. A generation counter stops a slow refresh that
 * started before an eviction from storing a snapshot that is already out of date.
 */
@Service
public class KpiService {

    private static final Duration CACHE_TTL = Duration.ofSeconds(60);

    private record CachedSnapshot(long generation, KpiSnapshotDTO dto) {}

    private final MemberRepository members;
    private final CESEvaluationRepository ces;
    private final SupportTicketRepository tickets;
    private final ActivityRepository activities;
    private final ActivityAttendanceRepository attendance;
    private final Clock clock;
    private final AtomicReference<CachedSnapshot> cache = new AtomicReference<>(new CachedSnapshot(0, null));

    @Autowired
    public KpiService(MemberRepository members, CESEvaluationRepository ces,
                      SupportTicketRepository tickets, ActivityRepository activities,
                      ActivityAttendanceRepository attendance) {
        this(members, ces, tickets, activities, attendance, Clock.systemUTC());
    }

    KpiService(MemberRepository members, CESEvaluationRepository ces,
               SupportTicketRepository tickets, ActivityRepository activities,
               ActivityAttendanceRepository attendance, Clock clock) {
        this.members = members;
        this.ces = ces;
        this.tickets = tickets;
        this.activities = activities;
        this.attendance = attendance;
        this.clock = clock;
    }

    public KpiSnapshotDTO current() {
        CachedSnapshot c = cache.get();
        if (c.dto() != null && c.dto().computedAt().plus(CACHE_TTL).isAfter(clock.instant())) {
            return c.dto();
        }
        return refresh();
    }

    public void evict() {
        cache.updateAndGet(c -> new CachedSnapshot(c.generation() + 1, null));
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void onDomainEvent(AtharEvent e) {
        evict();
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional(readOnly = true)
    public KpiSnapshotDTO refresh() {
        long gen = cache.get().generation();
        Instant now = clock.instant();
        Instant since = now.minus(Duration.ofDays(30));
        var unresolved = EnumSet.of(
                SupportTicket.Status.OPEN,
                SupportTicket.Status.IN_PROGRESS,
                SupportTicket.Status.WAITING_FOR_MEMBER);
        var cesTouchpoints = ces.averageByTouchpointSince(since);
        KpiSnapshotDTO s = new KpiSnapshotDTO(
                members.countByStatus(Member.Status.ACTIVE),
                members.countByStatus(Member.Status.PENDING_PAYMENT),
                members.countByStatus(Member.Status.EXPIRED),
                ces.averageScoreSince(since),
                ces.countByCreatedAtAfter(since),
                tickets.countByStatusIn(unresolved),
                now,
                members.countByStatus(Member.Status.SUSPENDED),
                members.sumAnnualFeeHalalasByStatus(Member.Status.ACTIVE),
                attendance.countByAttendedAtAfter(since),
                activities.countByStartsAtAfter(now),
                tickets.countByStatusInAndPriority(unresolved, SupportTicket.Priority.HIGH),
                members.countByTier(Member.Status.ACTIVE, Member.Role.MEMBER),
                tickets.countByDepartmentForStatuses(unresolved),
                members.countByStatus(Member.Status.PENDING_REVIEW),
                members.countByStatus(Member.Status.GRACE_PERIOD),
                members.countByStatusAndRoleAndExpiresAtBetween(
                        Member.Status.ACTIVE, Member.Role.MEMBER, now, now.plus(Duration.ofDays(30))),
                members.countByStatusAndRoleAndPoints(Member.Status.ACTIVE, Member.Role.MEMBER, 0),
                cesTouchpoints != null ? cesTouchpoints : java.util.List.of());
        // Store only if nothing was evicted meanwhile; otherwise the next read recomputes.
        cache.updateAndGet(c -> c.generation() == gen ? new CachedSnapshot(gen, s) : c);
        return s;
    }

    /**
     * Staff actions (suspend, tier edits, ticket triage, attendance) call this: the cache is evicted
     * once the caller's transaction has committed, so the next read sees the change and never a
     * change that is later rolled back. Outside a transaction it evicts now. Eviction cannot fail,
     * so a committed staff action never turns into an error here.
     */
    public void refreshAfterCommit() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    evict();
                }
            });
        } else {
            evict();
        }
    }
}
