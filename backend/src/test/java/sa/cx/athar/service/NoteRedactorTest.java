package sa.cx.athar.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class NoteRedactorTest {

    @Test
    void masksContactDetailsInStaffNotes() {
        assertThat(NoteRedactor.redact("اتصل على 0551234567")).isEqualTo("اتصل على [PHONE]");
        assertThat(NoteRedactor.redact("اتصل على ٠٥٥١٢٣٤٥٦٧")).isEqualTo("اتصل على [PHONE]");
        assertThat(NoteRedactor.redact("+966551234567 / sara@example.com"))
                .isEqualTo("[PHONE] / [EMAIL]");
        assertThat(NoteRedactor.redact("هوية 1012345678")).isEqualTo("هوية [NATIONAL_ID]");
        assertThat(NoteRedactor.redact("هوية 5000000009")).isEqualTo("هوية [NATIONAL_ID]");
        assertThat(NoteRedactor.redact("هوية 1023 456 781")).isEqualTo("هوية [NATIONAL_ID]");
        assertThat(NoteRedactor.redact("هوية 1023   456   781")).isEqualTo("هوية [NATIONAL_ID]");
        assertThat(NoteRedactor.redact("هوية 1012345678: 2026")).isEqualTo("هوية [NATIONAL_ID]: 2026");
        assertThat(NoteRedactor.redact("هوية 1012345678 : 2026")).isEqualTo("هوية [NATIONAL_ID] : 2026");
        assertThat(NoteRedactor.redact("هوية 1012345678 : 01")).isEqualTo("هوية [NATIONAL_ID] : 01");
        assertThat(NoteRedactor.redact("هوية 1012345678: 05")).isEqualTo("هوية [NATIONAL_ID]: 05");
        assertThat(NoteRedactor.redact("هوية 1023 456 781: 2026")).isEqualTo("هوية [NATIONAL_ID]: 2026");
        assertThat(NoteRedactor.redact("هوية 1023 456 781 : 12")).isEqualTo("هوية [NATIONAL_ID] : 12");
        assertThat(NoteRedactor.redact("إقامة 2123 456 789 شكرا")).isEqualTo("إقامة [NATIONAL_ID] شكرا");
        // Numbers typed with spaces, dashes or dots are still phone numbers.
        assertThat(NoteRedactor.redact("جواله 055 123 4567")).isEqualTo("جواله [PHONE]");
        assertThat(NoteRedactor.redact("+966 55-123-4567")).isEqualTo("[PHONE]");
        assertThat(NoteRedactor.redact("055.123.4567")).isEqualTo("[PHONE]");
        // Fixed lines (area codes 11-17), local and international, ASCII and Arabic digits.
        assertThat(NoteRedactor.redact("اتصل على 0113456789")).isEqualTo("اتصل على [PHONE]");
        assertThat(NoteRedactor.redact("اتصل على ٠١١٣٤٥٦٧٨٩")).isEqualTo("اتصل على [PHONE]");
        assertThat(NoteRedactor.redact("+966 12 345 6789")).isEqualTo("[PHONE]");
        assertThat(NoteRedactor.redact("0096613-345-6789")).isEqualTo("[PHONE]");
        // Parenthesised forms used in company contact lists.
        assertThat(NoteRedactor.redact("هاتف (011) 297-8750")).isEqualTo("هاتف [PHONE]");
        assertThat(NoteRedactor.redact("+966 (0) 13-8742222")).isEqualTo("[PHONE]");
        assertThat(NoteRedactor.redact("+966 (13) 874 2222")).isEqualTo("[PHONE]");
        assertThat(NoteRedactor.redact("(055) 123-4567")).isEqualTo("[PHONE]");
        assertThat(NoteRedactor.redact("+966 (0) 55 123 4567")).isEqualTo("[PHONE]");
        assertThat(NoteRedactor.redact("SA0380000000608010167519")).isEqualTo("[IBAN]");
        // Grouped the way banks print it, and lower-case.
        assertThat(NoteRedactor.redact("SA03 8000 0000 6080 1016 7519")).isEqualTo("[IBAN]");
        assertThat(NoteRedactor.redact("sa0380000000608010167519")).isEqualTo("[IBAN]");
    }

    @Test
    void leavesOrdinaryNotesAndMembershipNumbersAlone() {
        assertThat(NoteRedactor.redact("تم التواصل مع ATH-00001001")).isEqualTo("تم التواصل مع ATH-00001001");
        assertThat(NoteRedactor.redact(null)).isNull();
        assertThat(NoteRedactor.redact("")).isEmpty();
        // Dates and times are not national IDs.
        assertThat(NoteRedactor.redact("الموعد 2026-11-22 10:00")).isEqualTo("الموعد 2026-11-22 10:00");
        assertThat(NoteRedactor.redact("الموعد 2026 11 22 10:00")).isEqualTo("الموعد 2026 11 22 10:00");
        assertThat(NoteRedactor.redact("الموعد 2026 11 22 10: 00")).isEqualTo("الموعد 2026 11 22 10: 00");
        assertThat(NoteRedactor.redact("الموعد 2026 11 22 10 : 00")).isEqualTo("الموعد 2026 11 22 10 : 00");
    }
}
