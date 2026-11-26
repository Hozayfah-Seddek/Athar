package sa.cx.athar.ai.skill;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.document.Document;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.config.ModelClientProperties;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.ConfidenceEvaluator;
import sa.cx.athar.ai.guardrails.HandoffTicketService;
import sa.cx.athar.ai.rag.SemanticSearchService;

import java.util.List;

/**
 * Informational bylaw question-answering skill using vector search (RAG) + confidence guardrail.
 * Answers with grounded citations when confidence >= threshold, or hands off to staff ticket.
 */
@Slf4j
@Component
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class BylawRagSkill implements Skill {

    public static final String HANDOFF_MSG =
            "لم أجد إجابة موثوقة. إحالة استفسارك للدعم الفني وفتح تذكرة بذلك.";
    public static final String REQUESTER_DETAILS_REQUIRED_MSG =
            "لم أجد إجابة موثوقة. أدخل اسمك وبريدك الإلكتروني لإحالة استفسارك للدعم الفني وفتح تذكرة بذلك.";

    private final SemanticSearchService search;
    private final ConfidenceEvaluator confidence;
    private final HandoffTicketService handoff;
    private final ModelClientProperties props;

    @Override
    public String getName() {
        return "INFORMATIONAL";
    }

    @Override
    public String getDescription() {
        return "Bylaws RAG inquiry with confidence gating and human staff handoff";
    }

    @Override
    public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
        return execute(c, auth, null, null);
    }

    @Override
    public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth, String requesterName) {
        return execute(c, auth, requesterName, null);
    }

    @Override
    public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth,
                                   String requesterName, String requesterEmail) {
        if (props.mockMode()) {
            return handoff(c, auth, requesterName, requesterEmail);
        }
        try {
            List<Document> matches = search.search(c.redactedText());
            if (!confidence.isConfident(matches)) {
                return handoff(c, auth, requesterName, requesterEmail);
            }
            SemanticSearchService.Answer a = search.answer(c.redactedText(), confidence.confidentOnly(matches));
            return new ChatResponseDTO(a.text(), a.citations(), c.intent().name(), c.department().name(), null);
        } catch (RuntimeException e) {
            log.warn("RAG pipeline failed, handing off", e);
            return handoff(c, auth, requesterName, requesterEmail);
        }
    }

    private ChatResponseDTO handoff(IntentClassificationDTO c, Authentication auth,
                                    String requesterName, String requesterEmail) {
        HandoffTicketService.Result result = handoff.open(c, auth, requesterName, requesterEmail);
        String answer = result.requesterDetailsRequired() ? REQUESTER_DETAILS_REQUIRED_MSG : HANDOFF_MSG;
        return new ChatResponseDTO(answer, List.of(), c.intent().name(), c.department().name(),
                result.ticketId(), result.requesterDetailsRequired());
    }
}
