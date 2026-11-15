package sa.cx.athar.ai.guardrails;

import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;

import java.util.regex.Pattern;

/**
 * Zero-PII gate: nothing reaches the LLM, the logs, or a support ticket without passing through redact().
 * Covers Saudi IBAN, national ID / Iqama, mobile numbers, and email. Arabic-Indic digits are normalised first.
 * Membership numbers (ATH-########) are intentionally kept: they are needed for verification and are not personal data.
 */
@Component
@ConditionalOnAiEnabled
public class PrivacyFilter {

    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+");
    private static final Pattern IBAN = Pattern.compile("(?i)\\bSA\\d{2}(?:\\s?\\d){20}\\b");
    private static final Pattern PHONE = Pattern.compile("(?<!\\d)(?:\\+?966|00966|0)5\\d{8}(?!\\d)");
    private static final Pattern NATIONAL_ID = Pattern.compile("(?<!\\d)[12]\\d{9}(?!\\d)");

    public String redact(String text) {
        if (text == null) return "";
        String s = normaliseDigits(text);
        s = EMAIL.matcher(s).replaceAll("[EMAIL]");
        s = IBAN.matcher(s).replaceAll("[IBAN]");
        s = PHONE.matcher(s).replaceAll("[PHONE]");
        s = NATIONAL_ID.matcher(s).replaceAll("[NATIONAL_ID]");
        return s;
    }

    static String normaliseDigits(String s) {
        StringBuilder out = new StringBuilder(s.length());
        for (char c : s.toCharArray()) {
            if (c >= '\u0660' && c <= '\u0669') out.append((char) ('0' + c - '\u0660'));      // Arabic-Indic
            else if (c >= '\u06F0' && c <= '\u06F9') out.append((char) ('0' + c - '\u06F0')); // Extended (Persian)
            else out.append(c);
        }
        return out.toString();
    }
}
