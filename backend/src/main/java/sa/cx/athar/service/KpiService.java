package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.repository.CESEvaluationRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.SupportTicketRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.concurrent.atomic.AtomicReference;

/** Executive KPI snapshot, recomputed on every domain event (see AtharEventListener) and on staff actions. */
@Service
@RequiredArgsConstructor
public class KpiService {

    private static final Logger LOG = LoggerFactory.getLogger(KpiService.class);

    private final MemberRepository members;
    private final CESEvaluationRepository ces;
    private final SupportTicketRepository tickets;
    private final ActivityRepository activities;
    private final ActivityAttendanceRepository attendance;
    private final AtomicReference<KpiSnapshotDTO> snapshot = new AtomicReference<>();

    public KpiSnapshotDTO current() {
        KpiSnapshotDTO s = snapshot.get();
        return s != null ? s : refresh();
    }

    @EventListener(ApplicationReadyEvent.class)
    @Transactional(readOnly = true)
    public KpiSnapshotDTO refresh() {
        Instant now = Instant.now();
        Instant since = now.minus(Duration.ofDays(30));
        var unresolved = EnumSet.of(SupportTicket.Status.OPEN, SupportTicket.Status.IN_PROGRESS);
        KpiSnapshotDTO s = new KpiSnapshotDTO(
                members.countByStatus(Member.Status.ACTIVE),
                members.countByStatus(Member.Status.PENDING_PAYMENT),
                members.countByStatus(Member.Status.EXPIRED),
                ces.averageScoreSince(since),
                ces.countByCreatedAtAfter(since),
                tickets.countByStatus(SupportTicket.Status.OPEN),
                now,
                members.countByStatus(Member.Status.SUSPENDED),
                members.sumAnnualFeeHalalasByStatus(Member.Status.ACTIVE),
                attendance.countByAttendedAtAfter(since),
                activities.countByStartsAtAfter(now),
                tickets.countByStatusInAndPriority(unresolved, SupportTicket.Priority.HIGH),
                members.countByTier(Member.Status.ACTIVE, Member.Role.MEMBER),
                tickets.countByDepartmentForStatuses(unresolved));
        // A slower refresh that started earlier must not replace a snapshot computed later.
        return snapshot.accumulateAndGet(s, (old, fresh) ->
                old != null && old.computedAt().isAfter(fresh.computedAt()) ? old : fresh);
    }

    /**
     * Recompute once the caller's transaction has committed, so the snapshot sees the change
     * (and never a change that is later rolled back). Outside a transaction it refreshes now.
     */
    public void refreshAfterCommit() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    // The staff action is already committed: a failed recount must not turn it into an error.
                    try {
                        refresh();
                    } catch (RuntimeException e) {
                        LOG.warn("KPI refresh after commit failed; the previous snapshot stays until the next refresh", e);
                    }
                }
            });
        } else {
            refresh();
        }
    }
}
