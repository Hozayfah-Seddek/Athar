package sa.cx.athar.ai.skill;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.HandoffTicketService;
import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.ai.intent.IntentClassifier;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Core AI dispatcher: routes recognized intents to registered modular skills,
 * enforcing role-based authorization, zero-PII privacy redaction, and graceful fallbacks.
 * Enriched with deterministic sitemap and workflow guidance.
 */
@Slf4j
@Service
@ConditionalOnAiEnabled
public class SkillDispatcher {

    public static final String AUTH_DENIED_MSG_AR = "هذا الأمر متاح لموظفي الجمعية فقط.";
    public static final String AUTH_DENIED_MSG_EN = "This command is restricted to association staff only.";
    public static final String UNEXPECTED_ERROR_AR = "تعذر تنفيذ الأمر. حاول مرة أخرى أو تواصل مع إدارة الجمعية.";

    private static final Pattern EN_NEXT_PATTERN = Pattern.compile("\\b(next|after|then)\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern EN_PREV_PATTERN = Pattern.compile("\\b(before|prior|prev|previous)\\b", Pattern.CASE_INSENSITIVE);

    private final Map<String, Skill> skills;
    private final IntentClassifier classifier;
    private final AuthorizationChecker authChecker;
    private final HandoffTicketService handoff;
    private final SitemapRegistry sitemapRegistry;
    private final WorkflowRegistry workflowRegistry;

    public SkillDispatcher(List<Skill> skillList,
                           IntentClassifier classifier,
                           AuthorizationChecker authChecker,
                           HandoffTicketService handoff) {
        this(skillList, classifier, authChecker, handoff, null, null);
    }

    @Autowired
    public SkillDispatcher(List<Skill> skillList,
                           IntentClassifier classifier,
                           AuthorizationChecker authChecker,
                           HandoffTicketService handoff,
                           @Autowired(required = false) SitemapRegistry sitemapRegistry,
                           @Autowired(required = false) WorkflowRegistry workflowRegistry) {
        this.skills = skillList.stream().collect(Collectors.toMap(
                s -> s.getName().toUpperCase(Locale.ROOT),
                Function.identity(),
                (existing, replacing) -> existing
        ));
        this.classifier = classifier;
        this.authChecker = authChecker;
        this.handoff = handoff;
        this.sitemapRegistry = sitemapRegistry;
        this.workflowRegistry = workflowRegistry;
        log.info("SkillDispatcher initialized with {} skills: {}", skills.size(), skills.keySet());
    }

    /**
     * Detects if the provided text contains Arabic characters.
     */
    public static boolean isArabicText(String text) {
        if (text == null) return false;
        return text.codePoints().anyMatch(cp ->
                (cp >= 0x0600 && cp <= 0x06FF) ||
                (cp >= 0x0750 && cp <= 0x077F) ||
                (cp >= 0x08A0 && cp <= 0x08FF) ||
                (cp >= 0xFB50 && cp <= 0xFDFF) ||
                (cp >= 0xFE70 && cp <= 0xFEFF));
    }

    static boolean isNextDirection(String text) {
        if (text == null) return false;
        String lower = text.toLowerCase(Locale.ROOT);
        return lower.contains("بعد") || lower.contains("التالي") || EN_NEXT_PATTERN.matcher(text).find();
    }

    static boolean isPrevDirection(String text) {
        if (text == null) return false;
        String lower = text.toLowerCase(Locale.ROOT);
        return lower.contains("قبل") || lower.contains("سابق") || EN_PREV_PATTERN.matcher(text).find();
    }

    /**
     * Dispatches user message to the appropriate skill, checking authorization and handling fallbacks.
     */
    public ChatResponseDTO dispatch(String rawMessage, Authentication auth) {
        return dispatch(rawMessage, auth, null, null);
    }

    public ChatResponseDTO dispatch(String rawMessage, Authentication auth, String requesterName) {
        return dispatch(rawMessage, auth, requesterName, null);
    }

    public ChatResponseDTO dispatch(String rawMessage, Authentication auth,
                                    String requesterName, String requesterEmail) {
        IntentClassificationDTO classification = classifier.classify(rawMessage);
        String intentKey = classification.intent().name().toUpperCase(Locale.ROOT);
        boolean isArabic = isArabicText(rawMessage);

        if (classification.intent() == Intent.INFORMATIONAL) {
            if (workflowRegistry != null) {
                var wfOpt = workflowRegistry.findMatchByQuery(rawMessage);
                if (wfOpt.isPresent()) {
                    var wf = wfOpt.get();
                    WorkflowRegistry.WorkflowStep step;
                    if (isNextDirection(rawMessage)) {
                        step = wf.nextStep();
                    } else if (isPrevDirection(rawMessage)) {
                        step = wf.prevStep();
                    } else {
                        step = wf.howStep();
                    }
                    String guidance = isArabic ? step.guidanceAr() : step.guidanceEn();
                    return new ChatResponseDTO(
                            guidance,
                            List.of(step.targetPath()),
                            classification.intent().name(),
                            classification.department().name(),
                            null
                    );
                }
            }
            if (sitemapRegistry != null) {
                var entryOpt = sitemapRegistry.findMatchByQuery(rawMessage);
                if (entryOpt.isPresent()) {
                    var entry = entryOpt.get();
                    String msg = isArabic
                            ? "يمكنك الانتقال إلى " + entry.titleAr() + " عبر الرابط: " + entry.path()
                            : "You can navigate to " + entry.titleEn() + " at: " + entry.path();
                    return new ChatResponseDTO(
                            msg,
                            List.of(entry.path()),
                            classification.intent().name(),
                            classification.department().name(),
                            null
                    );
                }
            }
        }

        Skill skill = skills.get(intentKey);
        if (skill == null) {
            log.warn("No registered skill for intent: {}", intentKey);
            skill = skills.get("INFORMATIONAL");
            if (skill == null) {
                return new ChatResponseDTO(
                        isArabic ? UNEXPECTED_ERROR_AR : "Service currently unavailable.",
                        List.of(), classification.intent().name(), classification.department().name(), null
                );
            }
        }

        if (!authChecker.isAuthorized(skill, auth)) {
            log.warn("Unauthorized attempt to invoke skill: {}", skill.getName());
            return new ChatResponseDTO(
                    isArabic ? AUTH_DENIED_MSG_AR : AUTH_DENIED_MSG_EN,
                    List.of(), classification.intent().name(), classification.department().name(), null
                );
        }

        try {
            return skill.execute(classification, auth, requesterName, requesterEmail);
        } catch (Exception e) {
            log.warn("Skill execution failed for {}", skill.getName(), e);
            HandoffTicketService.Result result = handoff.open(classification, auth, requesterName, requesterEmail);
            String answer;
            if (result.requesterDetailsRequired()) {
                answer = isArabic
                        ? BylawRagSkill.REQUESTER_DETAILS_REQUIRED_MSG
                        : "I could not find a verified answer. Enter your name and email to refer your question to technical support and open a ticket.";
            } else {
                answer = isArabic ? BylawRagSkill.HANDOFF_MSG
                        : "Unable to process your request. A ticket has been opened for staff.";
            }
            return new ChatResponseDTO(
                    answer, List.of(), classification.intent().name(), classification.department().name(),
                    result.ticketId(), result.requesterDetailsRequired()
            );
        }
    }

    public Map<String, Skill> getRegisteredSkills() {
        return Map.copyOf(skills);
    }
}
