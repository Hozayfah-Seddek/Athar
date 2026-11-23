package sa.cx.athar.service;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Masks personal data that staff might paste into a free-text ticket note, so the Zero-PII rule
 * of the ticket table also holds for staff input. Same patterns as the AI PrivacyFilter, kept in
 * the core package because core code must not depend on {@code sa.cx.athar.ai}.
 */
public final class NoteRedactor {

    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+");
    private static final Pattern IBAN = Pattern.compile("(?i)\\bSA\\d{2}(?:\\s?\\d){20}\\b");
    /**
     * Start of a Saudi number: 0, or +966 / 00966 with an optional "(0)", in any of the usual
     * written forms ("055...", "(055)", "+966 55", "+966 (0) 13", "00966-13").
     */
    private static final String PREFIX = "(?<!\\d)(?:(?:\\+?966|00966)[\\s.-]*(?:\\(0\\)[\\s.-]*)?\\(?|\\(?0)";
    /** Mobile: 5 and eight more digits, e.g. 055 123 4567, (055) 123-4567, +966 (0) 55 123 4567. */
    private static final Pattern PHONE = Pattern.compile(PREFIX + "5(?:\\d\\)|\\)?[\\s.-]?\\d)(?:[\\s.-]?\\d){7}(?!\\d)");
    /** Fixed line: area code 11-17 and seven digits, e.g. 011 345 6789, (011) 297-8750, +966 (0) 13-8742222. */
    private static final Pattern LANDLINE = Pattern.compile(PREFIX + "1[1-7]\\)?(?:[\\s.-]?\\d){7}(?!\\d)");
    /**
     * Saudi national ID / iqama: 1, 2, 3, 4, 5, 7, 8 then nine digits, also when grouped with spaces ("1023 456 781").
     * Dashes are not accepted on purpose: "2026-11-22 10:00" would otherwise look like an ID.
     */
    private static final Pattern NATIONAL_ID = Pattern.compile("(?<!\\d)[1234578](?:\\s*\\d){9}(?!\\d)");
    private static final Pattern COMPLETE_DATE_TIME = Pattern.compile(
            "(?<!\\d)(?:(?:19|20)\\d{2}[\\s./-]+(?:0?[1-9]|1[0-2])[\\s./-]+(?:0?[1-9]|[12]\\d|3[01])"
            + "|(?:0?[1-9]|[12]\\d|3[01])[\\s./-]+(?:0?[1-9]|1[0-2])[\\s./-]+(?:19|20)\\d{2})"
            + "\\s+(?:[01]?\\d|2[0-3])\\s*:\\s*[0-5]\\d(?:\\s*:\\s*[0-5]\\d)?(?!\\d)");

    private NoteRedactor() {}

    public static String redact(String text) {
        if (text == null) return null;
        String s = normaliseDigits(text); // "٠٥٥..." typed on an Arabic keyboard is still a phone number
        s = EMAIL.matcher(s).replaceAll("[EMAIL]");
        s = IBAN.matcher(s).replaceAll("[IBAN]");
        s = PHONE.matcher(s).replaceAll("[PHONE]");
        s = LANDLINE.matcher(s).replaceAll("[PHONE]");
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

    static String normaliseDigits(String s) {
        StringBuilder out = new StringBuilder(s.length());
        for (char c : s.toCharArray()) {
            if (c >= '\u0660' && c <= '\u0669') out.append((char) ('0' + c - '\u0660'));
            else if (c >= '\u06F0' && c <= '\u06F9') out.append((char) ('0' + c - '\u06F0'));
            else out.append(c);
        }
        return out.toString();
    }
}
