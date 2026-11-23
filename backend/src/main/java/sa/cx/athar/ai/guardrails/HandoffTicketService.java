package sa.cx.athar.ai.guardrails;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.dto.TicketDraftDTO;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.SupportTicketRepository;

import java.util.UUID;

/**
 * Fallback triage: turns the classifier output into a {@link TicketDraftDTO} and stores it.
 * Only redacted text ever reaches the ticket (see TicketDraftFactory).
 */
@Service
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class HandoffTicketService {

    private final SupportTicketRepository tickets;

    @Transactional
    public UUID open(IntentClassificationDTO c) {
        return save(TicketDraftFactory.from(c));
    }

    /** Private on purpose: every ticket must go through TicketDraftFactory, which only sees redacted text. */
    private UUID save(TicketDraftDTO draft) {
        SupportTicket t = new SupportTicket();
        t.setDepartment(draft.department());
        t.setIntent(draft.intent());
        t.setPriority(draft.priority());
        t.setSummaryAr(draft.summaryAr());
        t.setQuestionRedacted(draft.questionRedacted());
        t.setMembershipNumber(draft.membershipNumber());
        return tickets.save(t).getId();
    }
}
