package sa.cx.athar.ai.intent;

import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.config.ModelClientProperties;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.PrivacyFilter;
import sa.cx.athar.model.SupportTicket.Department;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Semantic Intent Router: Uses a lightweight cloud LLM call purely for intent classification and department
 * routing, accepting any Arabic dialect (Najdi, Hijazi, Gulf, Egyptian) or English with zero hallucinations.
 * Seamlessly falls back to deterministic keyword routing in mock mode or if the cloud model is unreachable.
 */
@Slf4j
@Component
@ConditionalOnAiEnabled
public class IntentClassifier {

    public static final Pattern MEMBERSHIP_NUMBER = Pattern.compile("(?i)\\bATH-\\d{8}\\b");

    private static final String ROUTER_SYSTEM_PROMPT = """
            You are a semantic intent router for the Saudi Customer Experience Association (Athar / أثر) assistant.
            Analyze the user message (which may be in Modern Standard Arabic, Saudi/Gulf dialects such as "ابي", "وش وضعي", "ابغى اتحقق", "سوي فئة", or English).
            Classify the message into an INTENT and a DEPARTMENT.

            INTENT TYPES:
            1. "MEMBER_VERIFICATION": User wants to verify a membership certificate (ATH-########), or asks about their own membership status, renewal reminder, Ambassador welcome post date, bank transfer status, or self-service upgrade from Affiliate to Ambassador.
            2. "STAFF_COMMAND": Administrative or executive command by staff to draft/create a membership tier OR query live executive KPIs, active member counts, revenue, CES insights, or pending bank transfers.
            3. "INFORMATIONAL": Inquiries about association bylaws, policies, fees, registration conditions, events, attendance, or general questions.

            DEPARTMENTS:
            - "FINANCE": Fees, payments, invoices, refunds, renewals, bank transfers.
            - "EVENTS": Workshops, summits, volunteering, attendance, activities.
            - "LEGAL": Bylaws, constitution, articles, policies, complaints, rights, violations.
            - "MEMBERSHIP": General onboarding, joining conditions, profile, tier benefits, certificates.

            Respond with ONLY a raw JSON object matching this exact schema:
            {
              "intent": "MEMBER_VERIFICATION" | "STAFF_COMMAND" | "INFORMATIONAL",
              "department": "MEMBERSHIP" | "FINANCE" | "EVENTS" | "LEGAL"
            }
            """;

    private static final List<String> PERSONAL_BANK_TRANSFER =
            List.of("حالة التحويل البنكي", "حالة تحويلي", "تحويلي البنكي",
                    "التحويل البنكي الخاص بي", "التحويلات البنكية الخاصة بي", "my bank transfer",
                    "my bank transfers", "bank transfer status");
    private static final List<String> STAFF_COMMANDS =
            List.of("أنشئ فئة", "انشئ فئة", "مسودة فئة", "سوي فئة", "create tier", "draft tier",
                    "ملخص المؤشرات", "مؤشرات الأداء", "رؤى الإدارة", "تقرير الأعضاء", "التحويلات البنكية",
                    "تحويلات بنكية", "kpi", "insights", "executive summary", "bank transfers");
    private static final List<String> VERIFY =
            List.of("تحقق من عضوية", "التحقق من عضوية", "شيك على عضوية", "verify membership", "check membership",
                    "حالة عضويتي", "وش وضع عضويتي", "موعد الترحيب", "ترحيب السفير", "ترقية عضويتي",
                    "أرقي عضويتي", "ارقي عضويتي", "التحويل البنكي", "my membership",
                    "upgrade my membership", "upgrade my tier", "my upgrade", "welcome post");
    private static final List<String> FINANCE =
            List.of("رسوم", "دفع", "فاتورة", "استرداد", "سداد", "سعر", "كم تكلفة", "fee", "payment", "invoice", "refund");
    private static final List<String> EVENTS =
            List.of("فعالية", "فعاليات", "ورشة", "تطوع", "حضور", "نشاط", "event", "workshop", "volunteer", "attend");
    private static final List<String> LEGAL =
            List.of("لائحة", "نظام أساسي", "مادة", "شكوى", "ميثاق", "قانون", "حقوق", "bylaw", "legal", "complaint", "policy");

    private final PrivacyFilter privacy;
    private final ChatClient chatClient;
    private final ModelClientProperties props;
    private final JsonMapper json;

    private record RouterResponse(String intent, String department) {}

    @org.springframework.beans.factory.annotation.Autowired
    public IntentClassifier(PrivacyFilter privacy,
                            ObjectProvider<ChatClient> chatClientProvider,
                            ModelClientProperties props) {
        this.privacy = privacy;
        this.chatClient = chatClientProvider != null ? chatClientProvider.getIfAvailable() : null;
        this.props = props;
        this.json = JsonMapper.builder().build();
    }

    public IntentClassifier(PrivacyFilter privacy,
                            ChatClient chatClient,
                            ModelClientProperties props) {
        this.privacy = privacy;
        this.chatClient = chatClient;
        this.props = props;
        this.json = JsonMapper.builder().build();
    }

    public IntentClassifier(PrivacyFilter privacy) {
        this(privacy, (ChatClient) null, null);
    }

    public IntentClassificationDTO classify(String rawText) {
        String redacted = privacy.redact(rawText).strip();

        // Fast-path: ATH-######## regex is unambiguously member verification and short-circuits locally
        if (MEMBERSHIP_NUMBER.matcher(redacted).find()) {
            return new IntentClassificationDTO(Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, redacted);
        }

        // If in mock mode or ChatClient not configured, use fast deterministic keyword fallback
        if (props == null || props.mockMode() || chatClient == null) {
            return classifyByKeywords(redacted);
        }

        // Semantic routing via Cloud LLM
        try {
            return classifyWithModel(redacted);
        } catch (Exception e) {
            log.warn("Semantic router fallback to keyword routing: {}", e.getMessage());
            return classifyByKeywords(redacted);
        }
    }

    private IntentClassificationDTO classifyWithModel(String redactedText) {
        String rawOutput = chatClient.prompt()
                .system(ROUTER_SYSTEM_PROMPT)
                .user(redactedText)
                .call()
                .content();

        if (rawOutput == null || rawOutput.isBlank()) {
            return classifyByKeywords(redactedText);
        }

        String cleanJson = stripMarkdownFences(rawOutput);
        try {
            RouterResponse response = json.readValue(cleanJson, RouterResponse.class);
            if (response == null || response.intent() == null || response.department() == null) {
                return classifyByKeywords(redactedText);
            }
            Intent intent = Intent.valueOf(response.intent().trim().toUpperCase(Locale.ROOT));
            Department dept = Department.valueOf(response.department().trim().toUpperCase(Locale.ROOT));
            return new IntentClassificationDTO(intent, dept, redactedText);
        } catch (Exception e) {
            log.warn("Semantic router output invalid [{}], falling back to keywords: {}", cleanJson, e.getMessage());
            return classifyByKeywords(redactedText);
        }
    }

    private IntentClassificationDTO classifyByKeywords(String redacted) {
        String lower = redacted.toLowerCase(Locale.ROOT);

        Intent intent;
        if (MEMBERSHIP_NUMBER.matcher(redacted).find() || containsAny(lower, PERSONAL_BANK_TRANSFER)) {
            intent = Intent.MEMBER_VERIFICATION;
        } else if (lower.startsWith("/") || containsAny(lower, STAFF_COMMANDS)) {
            intent = Intent.STAFF_COMMAND;
        } else if (containsAny(lower, VERIFY)) {
            intent = Intent.MEMBER_VERIFICATION;
        } else {
            intent = Intent.INFORMATIONAL;
        }

        Department dept;
        if (containsAny(lower, FINANCE)) {
            dept = Department.FINANCE;
        } else if (containsAny(lower, EVENTS)) {
            dept = Department.EVENTS;
        } else if (containsAny(lower, LEGAL)) {
            dept = Department.LEGAL;
        } else {
            dept = Department.MEMBERSHIP;
        }

        return new IntentClassificationDTO(intent, dept, redacted);
    }

    private static String stripMarkdownFences(String text) {
        String s = text.strip();
        if (s.startsWith("```json")) {
            s = s.substring(7);
        } else if (s.startsWith("```")) {
            s = s.substring(3);
        }
        if (s.endsWith("```")) {
            s = s.substring(0, s.length() - 3);
        }
        return s.strip();
    }

    private static boolean containsAny(String text, List<String> needles) {
        return needles.stream().anyMatch(text::contains);
    }
}
