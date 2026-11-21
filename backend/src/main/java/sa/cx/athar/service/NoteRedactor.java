package sa.cx.athar.service;

import java.util.regex.Pattern;

/**
 * Masks personal data that staff might paste into a free-text ticket note, so the Zero-PII rule
 * of the ticket table also holds for staff input. Same patterns as the AI PrivacyFilter, kept in
 * the core package because core code must not depend on {@code sa.cx.athar.ai}.
 */
public final class NoteRedactor {

    private static final Pattern EMAIL = Pattern.compile("[\\w.+-]+@[\\w-]+(\\.[\\w-]+)+");
    private static final Pattern IBAN = Pattern.compile("(?i)\\bSA\\d{2}(?:\\s?\\d){20}\\b");
    private static final Pattern PHONE = Pattern.compile("(?<!\\d)(?:\\+?966|00966|0)[\\s.-]?5(?:[\\s.-]?\\d){8}(?!\\d)");
    /** Saudi fixed lines: 0 or +966, then an area code 11-17 and seven digits (e.g. 011 345 6789). */
    private static final Pattern LANDLINE =
            Pattern.compile("(?<!\\d)(?:\\+?966|00966|0)[\\s.-]?1[1-7](?:[\\s.-]?\\d){7}(?!\\d)");
    private static final Pattern NATIONAL_ID = Pattern.compile("(?<!\\d)[12]\\d{9}(?!\\d)");

    private NoteRedactor() {}

    public static String redact(String text) {
        if (text == null) return null;
        String s = normaliseDigits(text); // "٠٥٥..." typed on an Arabic keyboard is still a phone number
        s = EMAIL.matcher(s).replaceAll("[EMAIL]");
        s = IBAN.matcher(s).replaceAll("[IBAN]");
        s = PHONE.matcher(s).replaceAll("[PHONE]");
        s = LANDLINE.matcher(s).replaceAll("[PHONE]");
        return NATIONAL_ID.matcher(s).replaceAll("[NATIONAL_ID]");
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
