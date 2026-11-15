package sa.cx.athar.ai.intent;

import org.junit.jupiter.api.Test;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.PrivacyFilter;
import sa.cx.athar.model.SupportTicket.Department;

import static org.assertj.core.api.Assertions.assertThat;

class IntentClassifierTest {

    private final IntentClassifier classifier = new IntentClassifier(new PrivacyFilter());

    @Test
    void routesVerification() {
        IntentClassificationDTO c = classifier.classify("هل العضوية ATH-00001234 سارية؟");
        assertThat(c.intent()).isEqualTo(Intent.MEMBER_VERIFICATION);
    }

    @Test
    void routesStaffCommand() {
        assertThat(classifier.classify("أنشئ فئة جديدة للشركات").intent()).isEqualTo(Intent.STAFF_COMMAND);
    }

    @Test
    void routesFinanceAndRedacts() {
        IntentClassificationDTO c = classifier.classify("كيف أسترد الرسوم؟ جوالي 0551234567");
        assertThat(c.intent()).isEqualTo(Intent.INFORMATIONAL);
        assertThat(c.department()).isEqualTo(Department.FINANCE);
        assertThat(c.redactedText()).doesNotContain("0551234567");
    }

    @Test
    void defaultsToMembership() {
        assertThat(classifier.classify("ما مزايا فئة السفير؟").department()).isEqualTo(Department.MEMBERSHIP);
    }
}
