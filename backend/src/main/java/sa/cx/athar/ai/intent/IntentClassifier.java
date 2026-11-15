package sa.cx.athar.ai.intent;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.PrivacyFilter;
import sa.cx.athar.model.SupportTicket.Department;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Deterministic, identity-blind classifier. Receives only the message text (never the session/user),
 * redacts PII first, then routes by keyword. No LLM call: same input -> same route, auditable.
 * ponytail: keyword rules; add an LLM fallback classifier for ambiguous text if routing accuracy proves too low.
 */
@Component
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class IntentClassifier {

    public static final Pattern MEMBERSHIP_NUMBER = Pattern.compile("(?i)\\bATH-\\d{8}\\b");

    private static final List<String> STAFF_COMMANDS =
            List.of("أنشئ فئة", "انشئ فئة", "مسودة فئة", "create tier", "draft tier");
    private static final List<String> VERIFY =
            List.of("تحقق من عضوية", "التحقق من عضوية", "verify membership", "check membership");
    private static final List<String> FINANCE =
            List.of("رسوم", "دفع", "فاتورة", "استرداد", "سداد", "fee", "payment", "invoice", "refund");
    private static final List<String> EVENTS =
            List.of("فعالية", "فعاليات", "ورشة", "تطوع", "حضور", "event", "workshop", "volunteer", "attend");
    private static final List<String> LEGAL =
            List.of("لائحة", "نظام أساسي", "مادة", "شكوى", "bylaw", "legal", "complaint", "policy");

    private final PrivacyFilter privacy;

    public IntentClassificationDTO classify(String rawText) {
        String redacted = privacy.redact(rawText).strip();
        String lower = redacted.toLowerCase(Locale.ROOT);

        Intent intent;
        if (lower.startsWith("/") || containsAny(lower, STAFF_COMMANDS)) intent = Intent.STAFF_COMMAND;
        else if (MEMBERSHIP_NUMBER.matcher(redacted).find() || containsAny(lower, VERIFY)) intent = Intent.MEMBER_VERIFICATION;
        else intent = Intent.INFORMATIONAL;

        Department dept;
        if (containsAny(lower, FINANCE)) dept = Department.FINANCE;
        else if (containsAny(lower, EVENTS)) dept = Department.EVENTS;
        else if (containsAny(lower, LEGAL)) dept = Department.LEGAL;
        else dept = Department.MEMBERSHIP;

        return new IntentClassificationDTO(intent, dept, redacted);
    }

    private static boolean containsAny(String text, List<String> needles) {
        return needles.stream().anyMatch(text::contains);
    }
}
