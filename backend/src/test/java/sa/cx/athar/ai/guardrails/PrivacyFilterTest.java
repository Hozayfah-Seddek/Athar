package sa.cx.athar.ai.guardrails;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PrivacyFilterTest {

    private final PrivacyFilter filter = new PrivacyFilter();

    @Test
    void redactsSaudiPii() {
        String out = filter.redact("هويتي 1012345678 وجوالي 0551234567 وبريدي a.b@x.sa وآيبان SA0380000000608010167519 وبديل 5000000009");
        assertThat(out).doesNotContain("1012345678", "0551234567", "a.b@x.sa", "SA0380000000608010167519", "5000000009")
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

    @Test
    void redactsGroupedNationalId() {
        assertThat(filter.redact("هويتي 1023 456 781 شكرا")).contains("[NATIONAL_ID] شكرا");
        assertThat(filter.redact("هويتي 1023   456   781 شكرا")).contains("[NATIONAL_ID] شكرا");
        assertThat(filter.redact("هوية 1012345678: 2026")).isEqualTo("هوية [NATIONAL_ID]: 2026");
        assertThat(filter.redact("هوية 1012345678 : 2026")).isEqualTo("هوية [NATIONAL_ID] : 2026");
        assertThat(filter.redact("هوية 1012345678 : 01")).isEqualTo("هوية [NATIONAL_ID] : 01");
        assertThat(filter.redact("هوية 1012345678: 05")).isEqualTo("هوية [NATIONAL_ID]: 05");
        assertThat(filter.redact("هوية 1023 456 781: 2026")).isEqualTo("هوية [NATIONAL_ID]: 2026");
        assertThat(filter.redact("هوية 1023 456 781 : 12")).isEqualTo("هوية [NATIONAL_ID] : 12");
        assertThat(filter.redact("إقامة 2123 456 789")).isEqualTo("إقامة [NATIONAL_ID]");
    }

    @Test
    void leavesDatesAlone() {
        assertThat(filter.redact("الموعد 2026-11-22 10:00")).isEqualTo("الموعد 2026-11-22 10:00");
        assertThat(filter.redact("الموعد 2026 11 22 10:00")).isEqualTo("الموعد 2026 11 22 10:00");
        assertThat(filter.redact("الموعد 2026 11 22 10: 00")).isEqualTo("الموعد 2026 11 22 10: 00");
        assertThat(filter.redact("الموعد 2026 11 22 10 : 00")).isEqualTo("الموعد 2026 11 22 10 : 00");
    }
}
