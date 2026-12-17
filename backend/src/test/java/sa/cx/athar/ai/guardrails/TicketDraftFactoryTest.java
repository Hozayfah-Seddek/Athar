package sa.cx.athar.ai.guardrails;

import org.junit.jupiter.api.Test;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.dto.TicketDraftDTO;
import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.model.SupportTicket.Department;
import sa.cx.athar.model.SupportTicket.Priority;

import static org.assertj.core.api.Assertions.assertThat;

class TicketDraftFactoryTest {

    private final PrivacyFilter privacy = new PrivacyFilter();

    private TicketDraftDTO draft(String raw, Department dept) {
        return TicketDraftFactory.from(new IntentClassificationDTO(Intent.INFORMATIONAL, dept, privacy.redact(raw)));
    }

    @Test
    void draftCarriesOnlyRedactedTextAndDerivedFields() {
        TicketDraftDTO d = draft("تم خصم الرسوم مرتين، رقمي 0551234567 وعضويتي ath-00001001", Department.FINANCE);

        assertThat(d.department()).isEqualTo(Department.FINANCE);
        assertThat(d.intent()).isEqualTo("INFORMATIONAL");
        assertThat(d.priority()).isEqualTo(Priority.HIGH);
        assertThat(d.questionRedacted()).contains("[PHONE]").doesNotContain("0551234567");
        assertThat(d.summaryAr()).startsWith("المالية: ").doesNotContain("0551234567");
        assertThat(d.membershipNumber()).isEqualTo("ATH-00001001");
    }

    @Test
    void priorityFollowsDepartmentRegardlessOfKeywords() {
        assertThat(draft("كم مبلغ الاشتراك السنوي؟", Department.FINANCE).priority()).isEqualTo(Priority.HIGH);
        assertThat(draft("استفسار عن اللائحة", Department.LEGAL).priority()).isEqualTo(Priority.HIGH);
        assertThat(draft("سؤال عاجل جداً", Department.MEMBERSHIP).priority()).isEqualTo(Priority.NORMAL);
        assertThat(draft("شكوى عاجلة عن الفعالية", Department.EVENTS).priority()).isEqualTo(Priority.LOW);
        assertThat(draft("متى موعد اللقاء السنوي؟", Department.EVENTS).membershipNumber()).isNull();
    }

    @Test
    void summaryIsTruncatedToOneLine() {
        String longText = "سؤال ".repeat(40) + "\nسطر ثاني";
        String summary = draft(longText, Department.LEGAL).summaryAr();

        assertThat(summary).startsWith("الشؤون القانونية: ").endsWith("…").doesNotContain("\n");
        assertThat(summary.length()).isLessThanOrEqualTo("الشؤون القانونية: ".length() + TicketDraftFactory.SUMMARY_MAX + 1);
    }

    @Test
    void missingDepartmentFallsBackToMembership() {
        TicketDraftDTO d = draft("سؤال عام", null);
        assertThat(d.department()).isEqualTo(Department.MEMBERSHIP);
        assertThat(d.priority()).isEqualTo(Priority.NORMAL);
        assertThat(d.summaryAr()).startsWith("العضويات: ");
    }

    @Test
    void landlinesAndSpacedNumbersNeverReachTheStoredTicket() {
        TicketDraftDTO d = draft("اتصلوا على 011 345 6789 أو (055) 123-4567", Department.MEMBERSHIP);
        assertThat(d.questionRedacted()).doesNotContain("345").doesNotContain("4567").contains("[PHONE]");
        assertThat(d.summaryAr()).doesNotContain("345").doesNotContain("4567");
    }
}
