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
            "لم أجد إجابة موثقة في لوائح الجمعية. تم تحويل سؤالك إلى الفريق المختص وسيتواصل معك قريباً.";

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
        if (props.mockMode()) {
            return new ChatResponseDTO(HANDOFF_MSG, List.of(), c.intent().name(), c.department().name(), handoff.open(c));
        }
        try {
            List<Document> matches = search.search(c.redactedText());
            if (!confidence.isConfident(matches)) {
                return new ChatResponseDTO(HANDOFF_MSG, List.of(), c.intent().name(), c.department().name(), handoff.open(c));
            }
            SemanticSearchService.Answer a = search.answer(c.redactedText(), confidence.confidentOnly(matches));
            return new ChatResponseDTO(a.text(), a.citations(), c.intent().name(), c.department().name(), null);
        } catch (RuntimeException e) {
            log.warn("RAG pipeline failed, handing off", e);
            return new ChatResponseDTO(HANDOFF_MSG, List.of(), c.intent().name(), c.department().name(), handoff.open(c));
        }
    }
}
