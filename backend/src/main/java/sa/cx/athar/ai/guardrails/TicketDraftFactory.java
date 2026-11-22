package sa.cx.athar.ai.guardrails;

import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.dto.TicketDraftDTO;
import sa.cx.athar.ai.intent.IntentClassifier;
import sa.cx.athar.model.SupportTicket.Department;
import sa.cx.athar.model.SupportTicket.Priority;
import sa.cx.athar.service.NoteRedactor;

import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;

/**
 * Turns a classified (already redacted) question into the ticket payload staff will triage.
 * Deterministic on purpose: no LLM call, so it works in mock mode and can never invent details.
 */
public final class TicketDraftFactory {

    static final int SUMMARY_MAX = 80;

    /** Money taken wrongly, complaints and explicit urgency go to the top of the queue. */
    private static final List<String> HIGH_SIGNALS = List.of(
            "شكوى", "اشتكي", "أشتكي", "احتيال", "مخالفة", "مرتين", "انخصم", "استرداد", "استرجاع",
            "عاجل", "ضروري", "بسرعة", "لم يتم تفعيل", "ما تفعلت", "ما انفعلت",
            "complaint", "fraud", "twice", "refund", "urgent", "asap", "not activated");

    /** Ideas and feedback can wait behind real problems. */
    private static final List<String> LOW_SIGNALS = List.of(
            "اقتراح", "اقترح", "فكرة", "ملاحظة", "suggestion", "idea", "feedback");

    private TicketDraftFactory() {}

    public static TicketDraftDTO from(IntentClassificationDTO c) {
        // Second pass with the core redactor: it also masks fixed lines and numbers written with
        // spaces, dashes or brackets, which the chat-time PrivacyFilter does not catch.
        String text = c.redactedText() == null ? "" : NoteRedactor.redact(c.redactedText()).strip();
        // department is NOT NULL in the schema; unclassified questions go to the membership desk.
        Department department = c.department() == null ? Department.MEMBERSHIP : c.department();
        return new TicketDraftDTO(
                department,
                c.intent().name(),
                priorityOf(text),
                summaryOf(department, text),
                text,
                membershipNumberIn(text));
    }

    static Priority priorityOf(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        if (HIGH_SIGNALS.stream().anyMatch(lower::contains)) return Priority.HIGH;
        if (LOW_SIGNALS.stream().anyMatch(lower::contains)) return Priority.LOW;
        return Priority.NORMAL;
    }

    static String summaryOf(Department department, String text) {
        String oneLine = text.replaceAll("\\s+", " ").strip();
        if (oneLine.length() > SUMMARY_MAX) {
            oneLine = oneLine.substring(0, SUMMARY_MAX).strip() + "…";
        }
        return departmentLabelAr(department) + ": " + (oneLine.isEmpty() ? "سؤال بدون نص" : oneLine);
    }

    static String membershipNumberIn(String text) {
        Matcher m = IntentClassifier.MEMBERSHIP_NUMBER.matcher(text);
        return m.find() ? m.group().toUpperCase(Locale.ROOT) : null;
    }

    static String departmentLabelAr(Department d) {
        if (d == null) return "عام";
        return switch (d) {
            case MEMBERSHIP -> "العضويات";
            case FINANCE -> "المالية";
            case EVENTS -> "الفعاليات";
            case LEGAL -> "الشؤون القانونية";
        };
    }
}
