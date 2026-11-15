package sa.cx.athar.ai.guardrails;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.SupportTicketRepository;

/** Fallback triage: logs a ticket for the detected department with the redacted question only. */
@Service
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class HandoffTicketService {

    private final SupportTicketRepository tickets;

    @Transactional
    public Long open(IntentClassificationDTO c) {
        SupportTicket t = new SupportTicket();
        t.setDepartment(c.department());
        t.setIntent(c.intent().name());
        t.setQuestionRedacted(c.redactedText());
        return tickets.save(t).getId();
    }
}
