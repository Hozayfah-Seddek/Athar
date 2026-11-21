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
        // Numbers typed with spaces, dashes or dots are still phone numbers.
        assertThat(NoteRedactor.redact("جواله 055 123 4567")).isEqualTo("جواله [PHONE]");
        assertThat(NoteRedactor.redact("+966 55-123-4567")).isEqualTo("[PHONE]");
        assertThat(NoteRedactor.redact("055.123.4567")).isEqualTo("[PHONE]");
        // Fixed lines (area codes 11-17), local and international, ASCII and Arabic digits.
        assertThat(NoteRedactor.redact("اتصل على 0113456789")).isEqualTo("اتصل على [PHONE]");
        assertThat(NoteRedactor.redact("اتصل على ٠١١٣٤٥٦٧٨٩")).isEqualTo("اتصل على [PHONE]");
        assertThat(NoteRedactor.redact("+966 12 345 6789")).isEqualTo("[PHONE]");
        assertThat(NoteRedactor.redact("0096613-345-6789")).isEqualTo("[PHONE]");
        assertThat(NoteRedactor.redact("SA0380000000608010167519")).isEqualTo("[IBAN]");
    }

    @Test
    void leavesOrdinaryNotesAndMembershipNumbersAlone() {
        assertThat(NoteRedactor.redact("تم التواصل مع ATH-00001001")).isEqualTo("تم التواصل مع ATH-00001001");
        assertThat(NoteRedactor.redact(null)).isNull();
        assertThat(NoteRedactor.redact("")).isEmpty();
    }
}
