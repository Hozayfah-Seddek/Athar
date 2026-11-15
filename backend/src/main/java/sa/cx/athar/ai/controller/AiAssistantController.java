package sa.cx.athar.ai.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.document.Document;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.config.ModelClientProperties;
import sa.cx.athar.ai.dto.ChatRequestDTO;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.ConfidenceEvaluator;
import sa.cx.athar.ai.guardrails.HandoffTicketService;
import sa.cx.athar.ai.intent.IntentClassifier;
import sa.cx.athar.ai.rag.BylawDocumentLoader;
import sa.cx.athar.ai.rag.SemanticSearchService;
import sa.cx.athar.ai.tools.MemberVerificationTool;
import sa.cx.athar.ai.tools.StaffDraftMembershipSkill;

import java.util.List;
import java.util.regex.Matcher;

/**
 * Chat pipeline: PrivacyFilter -> IntentClassifier -> one of
 *   MEMBER_VERIFICATION -> deterministic DB lookup (works without an LLM)
 *   STAFF_COMMAND       -> ROLE_STAFF only, LLM with StaffDraftMembershipSkill tool
 *   INFORMATIONAL       -> RAG; below confidence threshold -> HandoffTicketService
 */
@Slf4j
@RestController
@RequestMapping("/api/ai")
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class AiAssistantController {

    private static final String HANDOFF_MSG =
            "لم أجد إجابة موثقة في لوائح الجمعية. تم تحويل سؤالك إلى الفريق المختص وسيتواصل معك قريباً.";

    private final IntentClassifier classifier;
    private final SemanticSearchService search;
    private final ConfidenceEvaluator confidence;
    private final HandoffTicketService handoff;
    private final MemberVerificationTool verification;
    private final StaffDraftMembershipSkill draftSkill;
    private final BylawDocumentLoader bylaws;
    private final ChatClient chatClient;
    private final ModelClientProperties props;

    @Value("classpath:ai/prompts/staff-command-ar.st")
    private Resource staffPrompt;

    @PostMapping("/chat")
    public ChatResponseDTO chat(@Valid @RequestBody ChatRequestDTO req, Authentication auth) {
        IntentClassificationDTO c = classifier.classify(req.message());
        return switch (c.intent()) {
            case MEMBER_VERIFICATION -> verify(c);
            case STAFF_COMMAND -> staffCommand(c, auth);
            case INFORMATIONAL -> informational(c);
        };
    }

    @GetMapping("/admin/bylaws")
    public List<BylawDocumentLoader.BylawSummary> listBylaws() {
        return bylaws.summaries();
    }

    @PostMapping("/admin/bylaws/reindex")
    @ResponseStatus(HttpStatus.ACCEPTED)
    public void reindex() {
        bylaws.reindex();
    }

    private ChatResponseDTO verify(IntentClassificationDTO c) {
        Matcher m = IntentClassifier.MEMBERSHIP_NUMBER.matcher(c.redactedText());
        if (!m.find()) {
            return reply(c, "يرجى إرسال رقم العضوية بالصيغة ATH-########.", null);
        }
        MemberVerificationTool.Verification v = verification.verifyMembership(m.group());
        String text = v.found()
                ? "العضوية %s: الفئة %s، الحالة %s، سارية حتى %s.".formatted(v.membershipNumber(), v.tierNameAr(),
                        v.status(), v.validUntil() == null ? "—" : v.validUntil())
                : "لا توجد عضوية بالرقم %s.".formatted(v.membershipNumber());
        return reply(c, text, null);
    }

    private ChatResponseDTO staffCommand(IntentClassificationDTO c, Authentication auth) {
        boolean staff = auth != null && auth.getAuthorities().stream().anyMatch(a -> "ROLE_STAFF".equals(a.getAuthority()));
        if (!staff) return reply(c, "هذا الأمر متاح لموظفي الجمعية فقط.", null);
        if (props.mockMode()) return reply(c, "المساعد في الوضع التجريبي؛ أوامر الموظفين تتطلب مفتاح OPENAI_API_KEY.", null);
        try {
            String text = chatClient.prompt()
                    .system(staffPrompt)
                    .user(c.redactedText())
                    .tools(draftSkill)
                    .call()
                    .content();
            return reply(c, text, null);
        } catch (RuntimeException e) {
            log.warn("Staff command failed", e);
            return reply(c, "تعذر تنفيذ الأمر. حاول مرة أخرى أو استخدم لوحة الإدارة.", null);
        }
    }

    private ChatResponseDTO informational(IntentClassificationDTO c) {
        if (props.mockMode()) return reply(c, HANDOFF_MSG, handoff.open(c));
        try {
            List<Document> matches = search.search(c.redactedText());
            if (!confidence.isConfident(matches)) return reply(c, HANDOFF_MSG, handoff.open(c));
            SemanticSearchService.Answer a = search.answer(c.redactedText(), confidence.confidentOnly(matches));
            return new ChatResponseDTO(a.text(), a.citations(), c.intent().name(), c.department().name(), null);
        } catch (RuntimeException e) {
            log.warn("RAG pipeline failed, handing off", e);
            return reply(c, HANDOFF_MSG, handoff.open(c));
        }
    }

    private static ChatResponseDTO reply(IntentClassificationDTO c, String text, Long ticketId) {
        return new ChatResponseDTO(text, List.of(), c.intent().name(), c.department().name(), ticketId);
    }
}
