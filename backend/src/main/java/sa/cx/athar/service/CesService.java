package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.dto.CESScoreDTO;
import sa.cx.athar.event.AtharEvent.CesEvaluatedEvent;
import sa.cx.athar.event.AtharEventBus;
import sa.cx.athar.model.CESEvaluation;
import sa.cx.athar.repository.CESEvaluationRepository;
import sa.cx.athar.repository.MemberRepository;

import java.time.Instant;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class CesService {

    private final CESEvaluationRepository evaluations;
    private final MemberRepository members;
    private final AtharEventBus bus;

    @Transactional
    public void submit(UUID memberId, CESScoreDTO dto) {
        CESEvaluation e = new CESEvaluation();
        if (memberId != null) e.setMember(members.getReferenceById(memberId));
        e.setTouchpoint(dto.touchpoint());
        e.setScore((short) dto.score());
        e.setComment(dto.comment());
        evaluations.save(e);
        bus.publish(new CesEvaluatedEvent(e.getId(), memberId, dto.score(), Instant.now()));
    }
}
