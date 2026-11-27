package sa.cx.athar.ai.skill;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.HandoffTicketService;
import sa.cx.athar.ai.guardrails.SensitiveRequestGuard;
import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.ai.intent.IntentClassifier;
import sa.cx.athar.model.SupportTicket.Department;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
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
    private static final Pattern ADMIN_TIER_EDIT_PATH = Pattern.compile("(/admin/tiers/[0-9a-fA-F\\-]{36})");
    private static final Pattern EXPLICIT_REDIRECT_AR = Pattern.compile(
            "(?:خذني|ودني|انقلني|وجهني|حولني|افتح(?:\\s+لي)?|أفتح(?:\\s+لي)?|انتقل(?:\\s+بي)?|اذهب(?:\\s+بي)?|أريد\\s+الانتقال|اريد\\s+الانتقال|أبغى\\s+أروح|ابغى\\s+اروح|أبي\\s+أروح|ابي\\s+اروح|أدخلني|ادخلني)");
    private static final Pattern EXPLICIT_REDIRECT_EN = Pattern.compile(
            "(?i)\\b(?:take\\s+me\\s+to|redirect\\s+me\\s+to|redirect\\s+to|go\\s+to|navigate\\s+(?:me\\s+)?to|open(?:\\s+the)?|bring\\s+me\\s+to|send\\s+me\\s+to)\\b");

    private record RedirectTarget(String path, String label) {}

    private final Map<String, Skill> skills;
    private final IntentClassifier classifier;
    private final AuthorizationChecker authChecker;
    private final HandoffTicketService handoff;
    private final SitemapRegistry sitemapRegistry;
    private final WorkflowRegistry workflowRegistry;
    private final SensitiveRequestGuard sensitiveGuard;

    public SkillDispatcher(List<Skill> skillList,
                           IntentClassifier classifier,
                           AuthorizationChecker authChecker,
                           HandoffTicketService handoff) {
        this(skillList, classifier, authChecker, handoff, null, null, new SensitiveRequestGuard());
    }

    public SkillDispatcher(List<Skill> skillList,
                           IntentClassifier classifier,
                           AuthorizationChecker authChecker,
                           HandoffTicketService handoff,
                           SitemapRegistry sitemapRegistry,
                           WorkflowRegistry workflowRegistry) {
        this(skillList, classifier, authChecker, handoff, sitemapRegistry, workflowRegistry, new SensitiveRequestGuard());
    }

    @Autowired
    public SkillDispatcher(List<Skill> skillList,
                           IntentClassifier classifier,
                           AuthorizationChecker authChecker,
                           HandoffTicketService handoff,
                           @Autowired(required = false) SitemapRegistry sitemapRegistry,
                           @Autowired(required = false) WorkflowRegistry workflowRegistry,
                           @Autowired(required = false) SensitiveRequestGuard sensitiveGuard) {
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
        this.sensitiveGuard = sensitiveGuard != null ? sensitiveGuard : new SensitiveRequestGuard();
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
        boolean isArabic = isArabicText(rawMessage);

        if (sensitiveGuard != null && sensitiveGuard.isSensitiveRequest(rawMessage)) {
            log.warn("Refused sensitive information request");
            return new ChatResponseDTO(
                    isArabic ? SensitiveRequestGuard.REFUSAL_MSG_AR : SensitiveRequestGuard.REFUSAL_MSG_EN,
                    List.of(),
                    "REFUSED",
                    Department.LEGAL.name(),
                    null
            ).withAgentRole("SUPPORT_AGENT");
        }

        IntentClassificationDTO classification = classifier.classify(rawMessage);
        String intentKey = classification.intent().name().toUpperCase(Locale.ROOT);
        String defaultRole = agentRoleForIntent(classification.intent());

        if (classification.intent() == Intent.INFORMATIONAL) {
            if (sitemapRegistry != null && isExplicitRedirectRequest(rawMessage)) {
                var entryOpt = sitemapRegistry.findMatchByQuery(rawMessage);
                if (entryOpt.isPresent()) {
                    var entry = entryOpt.get();
                    String label = isArabic ? entry.titleAr() : entry.titleEn();
                    if (authChecker.hasAnyRole(entry.requiredRoles(), auth)) {
                        String msg = isArabic
                                ? "جارٍ نقلك إلى «" + label + "»…"
                                : "Redirecting you to \"" + label + "\"…";
                        return new ChatResponseDTO(
                                msg,
                                List.of(entry.path()),
                                classification.intent().name(),
                                classification.department().name(),
                                null,
                                false,
                                entry.path(),
                                label,
                                true,
                                false,
                                "SUPPORT_AGENT"
                        );
                    }
                    String denied = isArabic
                            ? "عذراً، ليس لديك صلاحية للوصول إلى «" + label + "»."
                            : "Sorry, you are not authorized to access \"" + label + "\".";
                    return new ChatResponseDTO(
                            denied,
                            List.of(),
                            classification.intent().name(),
                            classification.department().name(),
                            null
                    ).withAgentRole("SUPPORT_AGENT");
                }
            }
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
                    RedirectTarget redirect = resolveAuthorizedRedirect(step.targetPageKey(), step.targetPath(), auth, isArabic);
                    String answer = appendRedirectPrompt(guidance, redirect, isArabic);
                    return new ChatResponseDTO(
                            answer,
                            List.of(step.targetPath()),
                            classification.intent().name(),
                            classification.department().name(),
                            null,
                            false,
                            redirect != null ? redirect.path() : null,
                            redirect != null ? redirect.label() : null
                    ).withAgentRole("SUPPORT_AGENT");
                }
            }
            if (sitemapRegistry != null) {
                var entryOpt = sitemapRegistry.findMatchByQuery(rawMessage);
                if (entryOpt.isPresent()) {
                    var entry = entryOpt.get();
                    String msg = isArabic
                            ? "يمكنك الانتقال إلى " + entry.titleAr() + " عبر الرابط: " + entry.path()
                            : "You can navigate to " + entry.titleEn() + " at: " + entry.path();
                    RedirectTarget redirect = resolveAuthorizedRedirect(entry.pageKey(), entry.path(), auth, isArabic);
                    String answer = appendRedirectPrompt(msg, redirect, isArabic);
                    return new ChatResponseDTO(
                            answer,
                            List.of(entry.path()),
                            classification.intent().name(),
                            classification.department().name(),
                            null,
                            false,
                            redirect != null ? redirect.path() : null,
                            redirect != null ? redirect.label() : null
                    ).withAgentRole("SUPPORT_AGENT");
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
                ).withAgentRole(defaultRole);
            }
        }

        if (!authChecker.isAuthorized(skill, auth)) {
            log.warn("Unauthorized attempt to invoke skill: {}", skill.getName());
            return new ChatResponseDTO(
                    isArabic ? AUTH_DENIED_MSG_AR : AUTH_DENIED_MSG_EN,
                    List.of(), classification.intent().name(), classification.department().name(), null
                ).withAgentRole(defaultRole);
        }

        try {
            ChatResponseDTO response = skill.execute(classification, auth, requesterName, requesterEmail);
            return enrichSkillRedirectIfAuthorized(response, auth, isArabic).withAgentRole(defaultRole);
        } catch (Exception e) {
            log.warn("Skill execution failed for {}", skill.getName(), e);
            String answer = isArabic ? BylawRagSkill.NO_ANSWER_MSG_AR : BylawRagSkill.NO_ANSWER_MSG_EN;
            return new ChatResponseDTO(
                    answer, List.of(), classification.intent().name(), classification.department().name(),
                    null, false, null, null, false, true, defaultRole
            );
        }
    }

    /**
     * Explicit user-confirmed escalation to a support ticket.
     * Runs SensitiveRequestGuard and PrivacyFilter (via IntentClassifier) before opening the ticket.
     */
    public ChatResponseDTO escalate(String rawMessage, Authentication auth,
                                    String requesterName, String requesterEmail) {
        boolean isArabic = isArabicText(rawMessage);
        if (sensitiveGuard != null && sensitiveGuard.isSensitiveRequest(rawMessage)) {
            log.warn("Refused sensitive information escalation request");
            return new ChatResponseDTO(
                    isArabic ? SensitiveRequestGuard.REFUSAL_MSG_AR : SensitiveRequestGuard.REFUSAL_MSG_EN,
                    List.of(),
                    "REFUSED",
                    Department.LEGAL.name(),
                    null
            );
        }

        IntentClassificationDTO classification = classifier.classify(rawMessage);
        HandoffTicketService.Result result = handoff.open(classification, auth, requesterName, requesterEmail);
        if (result.requesterDetailsRequired()) {
            String answer = isArabic
                    ? BylawRagSkill.REQUESTER_DETAILS_REQUIRED_MSG
                    : BylawRagSkill.REQUESTER_DETAILS_REQUIRED_MSG_EN;
            return new ChatResponseDTO(
                    answer, List.of(), classification.intent().name(), classification.department().name(),
                    null, true
            );
        }
        String baseAnswer = BylawRagSkill.ticketCreatedMessage(result.ticketId(), isArabic);
        RedirectTarget ticketRedirect = null;
        if (result.ticketId() != null) {
            if (authChecker.hasAnyRole(List.of("ROLE_MEMBER"), auth)) {
                ticketRedirect = new RedirectTarget(
                        "/member/tickets?ticket=" + result.ticketId(),
                        isArabic ? "تفاصيل التذكرة" : "Ticket Details"
                );
            } else if (authChecker.hasAnyRole(List.of("ROLE_STAFF"), auth)) {
                ticketRedirect = new RedirectTarget(
                        "/admin/tickets",
                        isArabic ? "تذاكر الدعم" : "Support Tickets"
                );
            }
        }
        String answer = appendRedirectPrompt(baseAnswer, ticketRedirect, isArabic);
        return new ChatResponseDTO(
                answer, List.of(), classification.intent().name(), classification.department().name(),
                result.ticketId(), false,
                ticketRedirect != null ? ticketRedirect.path() : null,
                ticketRedirect != null ? ticketRedirect.label() : null,
                false, false, "SUPPORT_AGENT"
        );
    }

    private static String agentRoleForIntent(Intent intent) {
        if (intent == null) return "SUPPORT_AGENT";
        return switch (intent) {
            case MEMBER_VERIFICATION -> "MEMBERSHIP_AGENT";
            case STAFF_COMMAND -> "INSIGHTS_AGENT";
            case INFORMATIONAL -> "SUPPORT_AGENT";
        };
    }

    static boolean isExplicitRedirectRequest(String text) {
        if (text == null || text.isBlank()) return false;
        return EXPLICIT_REDIRECT_AR.matcher(text).find() || EXPLICIT_REDIRECT_EN.matcher(text).find();
    }

    private RedirectTarget resolveAuthorizedRedirect(String pageKey, String targetPath,
                                                     Authentication auth, boolean isArabic) {
        if (targetPath == null || !targetPath.startsWith("/")) {
            return null;
        }
        SitemapRegistry.SitemapEntry entry = (sitemapRegistry != null && pageKey != null)
                ? sitemapRegistry.findByPageKey(pageKey).orElse(null)
                : null;
        List<String> requiredRoles = entry != null ? entry.requiredRoles() : inferRequiredRoles(targetPath);
        if (!authChecker.hasAnyRole(requiredRoles, auth)) {
            return null;
        }
        String label = entry != null
                ? (isArabic ? entry.titleAr() : entry.titleEn())
                : targetPath;
        return new RedirectTarget(targetPath, label);
    }

    private static List<String> inferRequiredRoles(String path) {
        if (path.startsWith("/admin")) {
            return List.of("ROLE_STAFF");
        }
        if (path.startsWith("/member") || path.startsWith("/studio")) {
            return List.of("ROLE_MEMBER", "ROLE_STAFF");
        }
        return List.of();
    }

    private static String appendRedirectPrompt(String baseAnswer, RedirectTarget redirect, boolean isArabic) {
        if (redirect == null) {
            return baseAnswer;
        }
        String prompt = isArabic
                ? "\n\nهل ترغب في الانتقال إلى «" + redirect.label() + "» الآن؟"
                : "\n\nWould you like to go to \"" + redirect.label() + "\" now?";
        return baseAnswer + prompt;
    }

    private ChatResponseDTO enrichSkillRedirectIfAuthorized(ChatResponseDTO response,
                                                            Authentication auth,
                                                            boolean isArabic) {
        if (response == null || response.redirectPath() != null || response.answer() == null) {
            return response;
        }
        Matcher m = ADMIN_TIER_EDIT_PATH.matcher(response.answer());
        if (!m.find()) {
            return response;
        }
        String path = m.group(1);
        if (!authChecker.hasAnyRole(List.of("ROLE_STAFF"), auth)) {
            return response;
        }
        String label = isArabic ? "محرر فئة العضوية" : "Tier Editor";
        RedirectTarget target = new RedirectTarget(path, label);
        return new ChatResponseDTO(
                appendRedirectPrompt(response.answer(), target, isArabic),
                response.citations(),
                response.intent(),
                response.department(),
                response.handoffTicketId(),
                response.requesterDetailsRequired(),
                target.path(),
                target.label(),
                response.autoRedirect(),
                response.escalationOffered(),
                response.agentRole()
        );
    }

    public Map<String, Skill> getRegisteredSkills() {
        return Map.copyOf(skills);
    }
}
