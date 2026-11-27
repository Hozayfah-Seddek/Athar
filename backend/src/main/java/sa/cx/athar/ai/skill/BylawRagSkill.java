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
import java.util.UUID;

/**
 * Informational bylaw question-answering skill using vector search (RAG) + confidence guardrail.
 * Answers with grounded citations when confidence >= threshold, or offers optional ticket escalation.
 */
@Slf4j
@Component
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class BylawRagSkill implements Skill {

    public static final String NO_ANSWER_MSG_AR = "لم أجد إجابة.";
    public static final String NO_ANSWER_MSG_EN = "I couldn't find an answer.";
    public static final String HANDOFF_MSG =
            "تم إنشاء تذكرة الدعم بنجاح، ويمكنك متابعتها في صفحة التذاكر الخاصة بك.";
    public static final String REQUESTER_DETAILS_REQUIRED_MSG =
            "لفتح تذكرة الدعم، يرجى إدخال اسمك وبريدك الإلكتروني.";
    public static final String REQUESTER_DETAILS_REQUIRED_MSG_EN =
            "To open a support ticket, please enter your name and email.";

    public static String ticketCreatedMessage(UUID ticketId, boolean isArabic) {
        if (isArabic) {
            return "تم إنشاء تذكرة الدعم بنجاح، رقم التذكرة: #" + ticketId + "، ويمكنك متابعتها في صفحة التذاكر الخاصة بك.";
        }
        return "Support ticket created successfully, ticket number: #" + ticketId + ". You can find it on your tickets page.";
    }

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
            return offerEscalation(c);
        }
        try {
            List<Document> matches = search.search(c.redactedText());
            if (!confidence.isConfident(matches)) {
                return offerEscalation(c);
            }
            SemanticSearchService.Answer a = search.answer(c.redactedText(), confidence.confidentOnly(matches));
            return new ChatResponseDTO(a.text(), a.citations(), c.intent().name(), c.department().name(), null);
        } catch (RuntimeException e) {
            log.warn("RAG pipeline failed, offering escalation", e);
            return offerEscalation(c);
        }
    }

    private ChatResponseDTO offerEscalation(IntentClassificationDTO c) {
        boolean isArabic = SkillDispatcher.isArabicText(c.redactedText());
        String answer = isArabic ? NO_ANSWER_MSG_AR : NO_ANSWER_MSG_EN;
        return new ChatResponseDTO(answer, List.of(), c.intent().name(), c.department().name(),
                null, false, null, null, false, true);
    }
}
