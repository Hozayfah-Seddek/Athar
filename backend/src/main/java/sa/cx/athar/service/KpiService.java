package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.CESEvaluationRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.SupportTicketRepository;

import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.atomic.AtomicReference;

/** Executive KPI snapshot, recomputed on every domain event (see AtharEventListener). */
@Service
@RequiredArgsConstructor
public class KpiService {

    private final MemberRepository members;
    private final CESEvaluationRepository ces;
    private final SupportTicketRepository tickets;
    private final AtomicReference<KpiSnapshotDTO> snapshot = new AtomicReference<>();

    public KpiSnapshotDTO current() {
        KpiSnapshotDTO s = snapshot.get();
        return s != null ? s : refresh();
    }

    @EventListener(ApplicationReadyEvent.class)
    public KpiSnapshotDTO refresh() {
        Instant since = Instant.now().minus(Duration.ofDays(30));
        KpiSnapshotDTO s = new KpiSnapshotDTO(
                members.countByStatus(Member.Status.ACTIVE),
                members.countByStatus(Member.Status.PENDING_PAYMENT),
                members.countByStatus(Member.Status.EXPIRED),
                ces.averageScoreSince(since),
                ces.countByCreatedAtAfter(since),
                tickets.countByStatus(SupportTicket.Status.OPEN),
                Instant.now());
        snapshot.set(s);
        return s;
    }
}
