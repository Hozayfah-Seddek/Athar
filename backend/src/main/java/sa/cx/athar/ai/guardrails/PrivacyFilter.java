package sa.cx.athar.ai.guardrails;

import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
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
    private static final Pattern NATIONAL_ID = Pattern.compile("(?<!\\d)[1234578](?:\\s*\\d){9}(?!\\d)");
    private static final Pattern COMPLETE_DATE_TIME = Pattern.compile(
            "(?<!\\d)(?:(?:19|20)\\d{2}[\\s./-]+(?:0?[1-9]|1[0-2])[\\s./-]+(?:0?[1-9]|[12]\\d|3[01])"
            + "|(?:0?[1-9]|[12]\\d|3[01])[\\s./-]+(?:0?[1-9]|1[0-2])[\\s./-]+(?:19|20)\\d{2})"
            + "\\s+(?:[01]?\\d|2[0-3])\\s*:\\s*[0-5]\\d(?:\\s*:\\s*[0-5]\\d)?(?!\\d)");

    public String redact(String text) {
        if (text == null) return "";
        String s = normaliseDigits(text);
        s = EMAIL.matcher(s).replaceAll("[EMAIL]");
        s = IBAN.matcher(s).replaceAll("[IBAN]");
        s = PHONE.matcher(s).replaceAll("[PHONE]");
        return redactNationalIds(s);
    }

    private static String redactNationalIds(String s) {
        Matcher dtMatcher = COMPLETE_DATE_TIME.matcher(s);
        List<int[]> dateSpans = new ArrayList<>();
        while (dtMatcher.find()) {
            dateSpans.add(new int[]{dtMatcher.start(), dtMatcher.end()});
        }
        if (dateSpans.isEmpty()) {
            return NATIONAL_ID.matcher(s).replaceAll("[NATIONAL_ID]");
        }
        return NATIONAL_ID.matcher(s).replaceAll(mr -> {
            int start = mr.start();
            int end = mr.end();
            for (int[] span : dateSpans) {
                if (start < span[1] && end > span[0]) {
                    return mr.group();
                }
            }
            return "[NATIONAL_ID]";
        });
    }

    private static final Pattern ARABIC_DIACRITICS = Pattern.compile("[\\u064B-\\u065F\\u0670\\u0640]");

    /** Removes Arabic tashkeel (diacritics), superscript alef, and tatweel for keyword/regex matching. */
    public static String stripArabicDiacritics(String s) {
        if (s == null || s.isEmpty()) return "";
        return ARABIC_DIACRITICS.matcher(s).replaceAll("");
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
