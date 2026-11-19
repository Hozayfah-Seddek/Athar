package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionalEventListener;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.event.AtharEvent;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.CESEvaluationRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.SupportTicketRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicReference;

/** Executive KPI snapshot; cache is evicted post-commit on every domain event. */
@Service
@RequiredArgsConstructor
public class KpiService {

    private record CachedSnapshot(long generation, KpiSnapshotDTO dto) {}

    private final MemberRepository members;
    private final CESEvaluationRepository ces;
    private final SupportTicketRepository tickets;
    private final AtomicReference<CachedSnapshot> cache = new AtomicReference<>(new CachedSnapshot(0, null));

    public KpiSnapshotDTO current() {
        CachedSnapshot c = cache.get();
        return c.dto() != null ? c.dto() : refresh();
    }

    public void evict() {
        cache.updateAndGet(c -> new CachedSnapshot(c.generation() + 1, null));
    }

    @TransactionalEventListener(fallbackExecution = true)
    public void onDomainEvent(AtharEvent e) {
        evict();
    }

    @EventListener(ApplicationReadyEvent.class)
    public KpiSnapshotDTO refresh() {
        long gen = cache.get().generation();
        Instant since = Instant.now().minus(Duration.ofDays(30));
        KpiSnapshotDTO s = new KpiSnapshotDTO(
                members.countByStatus(Member.Status.ACTIVE),
                members.countByStatus(Member.Status.PENDING_PAYMENT),
                members.countByStatus(Member.Status.EXPIRED),
                ces.averageScoreSince(since),
                ces.countByCreatedAtAfter(since),
                tickets.countByStatus(SupportTicket.Status.OPEN),
                Instant.now());
        cache.updateAndGet(c -> c.generation() == gen ? new CachedSnapshot(gen, s) : c);
        return s;
    }
}
