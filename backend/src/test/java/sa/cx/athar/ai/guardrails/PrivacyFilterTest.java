package sa.cx.athar.ai.guardrails;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PrivacyFilterTest {

    private final PrivacyFilter filter = new PrivacyFilter();

    @Test
    void redactsSaudiPii() {
        String out = filter.redact("هويتي 1012345678 وجوالي 0551234567 وبريدي a.b@x.sa وآيبان SA0380000000608010167519");
        assertThat(out).doesNotContain("1012345678", "0551234567", "a.b@x.sa", "SA0380000000608010167519")
                .contains("[NATIONAL_ID]", "[PHONE]", "[EMAIL]", "[IBAN]");
    }

    @Test
    void normalisesArabicIndicDigitsBeforeMatching() {
        assertThat(filter.redact("رقمي ٠٥٥١٢٣٤٥٦٧")).contains("[PHONE]");
    }

    @Test
    void keepsMembershipNumber() {
        assertThat(filter.redact("تحقق من ATH-00001234")).contains("ATH-00001234");
    }
}
