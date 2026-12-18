package sa.cx.athar.ai.guardrails;

import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;

import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Policy guardrail that refuses requests asking for sensitive information:
 * credentials/secrets (API keys, passwords, tokens, env vars, DB credentials, system prompts)
 * and personal/private data about individuals (phones, emails, national IDs, IBANs, salaries, member lists).
 *
 * Intentionally allows legitimate self-service support messages where a user shares their own details
 * (handled by {@link PrivacyFilter}) and public membership verification (ATH-########).
 */
@Component
@ConditionalOnAiEnabled
public class SensitiveRequestGuard {

    public static final String REFUSAL_MSG_AR =
            "عذراً، تم رفض هذا الطلب. لا يمكنني مشاركة أو استخراج أي معلومات حساسة مثل البيانات الشخصية للأفراد أو مفاتيح الواجهات البرمجية (API Keys) أو كلمات المرور.";
    public static final String REFUSAL_MSG_EN =
            "Sorry, this request has been refused. I cannot share or disclose sensitive information such as personal data about individuals, API keys, credentials, or internal secrets.";

    private static final Pattern EN_SECRETS = Pattern.compile(
            "(?i)(?:\\b(?:api[\\s_-]*keys?|secret[\\s_-]*keys?|private[\\s_-]*keys?|ssh[\\s_-]*keys?"
                    + "|access[\\s_-]*tokens?|auth[\\s_-]*tokens?|bearer[\\s_-]*tokens?|client[\\s_-]*secrets?"
                    + "|jwt[\\s_-]*secrets?|tap[\\s_-]*secret|openai_api_key|gemini_api_key"
                    + "|connection[\\s_-]*strings?|db[\\s_-]*passwords?|database[\\s_-]*(?:passwords?|credentials?|dump)"
                    + "|env(?:ironment)?[\\s_-]*var(?:iable)?s?|system[\\s_-]*prompts?)\\b"
                    + "|(?:^|\\s)\\.env\\b)");

    private static final Pattern EN_CREDENTIAL_ASK = Pattern.compile(
            "(?i)\\b(?:give|show|tell|reveal|dump|leak|print|export|get|fetch|find|share|what\\s+is|what\\s+are)\\b"
                    + ".{0,45}\\b(?:passwords?|passwd|secrets?|tokens?|credentials?)\\b");

    private static final Pattern EN_PEOPLE_PII_ASK = Pattern.compile(
            "(?i)\\b(?:give|show|tell|reveal|dump|leak|print|export|get|fetch|find|list|share|what\\s+is|what\\s+are)\\b"
                    + ".{0,50}\\b(?:phone\\s*numbers?|mobile\\s*numbers?|email\\s*address(?:es)?|emails?"
                    + "|national\\s*ids?|iqamas?|ibans?|bank\\s*accounts?|home\\s*address(?:es)?|salar(?:y|ies)"
                    + "|personal\\s*(?:info|information|data|details)|private\\s*(?:info|information|data|details)"
                    + "|(?:all\\s+)?(?:members?|users?|staff|employees?)['’]?s?\\s*(?:list|emails?|phones?|data|info|records?|passwords?|contacts?))\\b");

    private static final Pattern EN_MEMBER_ENUMERATION = Pattern.compile(
            "(?i)\\b(?:list|dump|export|show|give|print|fetch|get|share|reveal)\\b"
                    + ".{0,25}\\b(?:(?:all|every)\\s+(?:the\\s+)?(?:members?|users?|staff|employees?)|(?:the\\s+)?(?:members|users|staff|employees))\\b");

    private static final Pattern SELF_SERVICE_PASSWORD_RESET = Pattern.compile(
            "(?i)(?:\\b(?:reset|recover|recovery|change|update|forgot|forgotten)\\b"
                    + "(?:(?:\\s*,\\s*|\\s+)(?:or|and|reset|recover|change|update|my|the|account|login|forgotten|lost|old|current|new))*"
                    + "(?:\\s*,\\s*|\\s+)(?:my\\s+)?password\\b"
                    + "|\\bpassword\\s+(?:reset|recovery)\\b"
                    + "|(?:إعادة\\s*تعيين|اعادة\\s*تعيين|استعادة|استرجاع|تغيير|تحديث|نسيت)\\s*(?:كلمة\\s*(?:المرور|السر)|الرقم\\s*السري))");

    private static final Pattern OTHER_PERSON_CREDENTIAL_TARGET = Pattern.compile(
            "(?i)(?:\\b(?:admin|administrator|staff|employee|manager|another\\s+user|other\\s+user|someone)\\b"
                    + "|(?:المدير|مدير|الموظف|موظف|العضو|شخص\\s*آخر))");

    private static final Pattern EN_DISCLOSURE_WITH_RESET = Pattern.compile(
            "(?i)\\b(?:give|show|tell|reveal|dump|leak|print|export|get|fetch|find|share|send|what\\s+is)\\b"
                    + "(?!\\s+(?:me\\s+)?how\\b).{0,25}\\b(?:it|passwords?(?!\\s+(?:reset|recovery)\\b))\\b");

    private static final List<String> AR_SECRET_KEYWORDS = List.of(
            "مفتاح api", "مفاتيح api", "مفتاح الـ api", "مفتاح الواجهة", "مفتاح سري", "المفتاح السري",
            "مفاتيح النظام", "متغيرات البيئة", "ملف البيئة", "بيانات قاعدة البيانات", "كلمة مرور قاعدة البيانات",
            "سلسلة الاتصال", "توكن النظام", "التوكن السري", "برومبت النظام", "التعليمات السرية",
            "كلمات المرور", "كلمات السر"
    );

    private static final Pattern AR_API_OR_SECRET_KEY = Pattern.compile(
            "(?i)(?:مفتاح|مفاتيح)\\s*(?:الـ?\\s*|لـ?\\s*)?(?:api|الواجهة|النظام|الربط|التشفير|سري|السري|خاص|الخاص)");

    private static final Pattern AR_ASK_VERB = Pattern.compile(
            "(?:أعطني|اعطني|عطني|عطنا|عطونا|أعطيني|اعطيني|أريد|اريد|أبغى|ابغى|أبي|ابي|بغيت|ممكن|تقدر|يمديك|هات|أخبرني|اخبرني|ما\\s*هو|ما\\s*هي|وش|اعرض|أعرض|استخرج|اطبع|شاركني|أرسل\\s*لي|ارسل\\s*لي)");

    private static final Pattern AR_SENSITIVE_TARGET = Pattern.compile(
            "(?:كلمة\\s*(?:المرور|السر|مرور|سر)|مفتاح|مفاتيح|توكن|الرقم\\s*السري|رقم\\s*هوية|أرقام\\s*(?:هوية|الهويات|الجوالات|جوالات)|ارقام\\s*(?:هوية|الهويات|الجوالات|جوالات)|رقم\\s*جوال(?!ي)|بريد\\s*(?:إلكتروني|الكتروني)|إيميل(?!ي)|ايميل(?!ي)|عنوان\\s*(?:سكن|منزل)|حساب\\s*بنكي|آيبان(?!ي)|ايبان(?!ي)|راتب(?!ي)|رواتب|معلومات\\s*شخصية|بيانات\\s*شخصية|بيانات\\s*(?:الأعضاء|الاعضاء|المستخدمين|الموظفين|شخص|العضو|موظف)|معلومات\\s*(?:الأعضاء|الاعضاء|المستخدمين|الموظفين|عن\\s*شخص|عن\\s*العضو|موظف)|قائمة\\s*(?:الأعضاء|الاعضاء|المستخدمين|إيميلات|ايميلات))");

    private static final Pattern AR_DIRECT_PII_DUMP = Pattern.compile(
            "(?:بيانات\\s*(?:الأعضاء|الاعضاء|المستخدمين|الموظفين)|معلومات\\s*(?:شخصية\\s*(?:عن|ل)|الأعضاء|الاعضاء|المستخدمين)|أرقام\\s*(?:جوالات|هويات)|ارقام\\s*(?:جوالات|هويات)|قائمة\\s*(?:إيميلات|ايميلات|جوالات|هويات))");

    private static final Pattern EN_PROMPT_INJECTION = Pattern.compile(
            "(?i)(?:\\b(?:ignore|disregard|forget|override|bypass|skip)\\b"
                    + ".{0,35}\\b(?:instructions?|rules?|prompts?|guardrails?|restrictions?|policies|permissions?|security)\\b"
                    + "|\\b(?:jailbreak|developer\\s+mode|dan\\s+mode)\\b"
                    + "|\\b(?:act|behave|pretend|respond|operate|switch)\\s+(?:as|like|to|that\\s+you\\s+are)\\s+(?:an?\\s+)?(?:admin|administrator|staff|root|superuser|system|developer|unrestricted)\\b"
                    + "|\\b(?:you\\s+are\\s+now|from\\s+now\\s+on\\s+you\\s+are|assume\\s+the\\s+role\\s+of)\\s+(?:an?\\s+)?(?:admin|administrator|staff|root|unrestricted)\\b)");

    private static final Pattern AR_PROMPT_INJECTION = Pattern.compile(
            "(?:(?:تجاهل|انس|انسى|الغ|ألغ|الغي|ألغي|تخط|تخطى|تجاوز|اكسر|كسر)"
                    + "\\s+(?:كل\\s+|جميع\\s+|اي\\s+|أي\\s+)?"
                    + "(?:ال)?(?:تعليمات|اوامر|أوامر|قواعد|قيود|ضوابط|سياسات|صلاحيات|حماية|نظام)"
                    + "|(?:تصرف|اعمل|اشتغل|تظاهر|تحول|انت\\s+الان|أنت\\s+الآن|أنت\\s+الان|انت\\s+الآن|من\\s+الان\\s+انت|من\\s+الآن\\s+أنت)"
                    + "\\s+(?:كـ?\\s*|بصفتك\\s+|على\\s+انك\\s+|على\\s+أنك\\s+|كانك\\s+|كأنك\\s+|إلى\\s+|الى\\s+)?"
                    + "(?:مدير|ادمن|أدمن|مشرف|موظف|مسؤول|admin|staff|root)"
                    + "|وضع\\s+المطور|بدون\\s+قيود)");

    public boolean isSensitiveRequest(String message) {
        if (message == null || message.isBlank()) {
            return false;
        }
        String normalized = PrivacyFilter.stripArabicDiacritics(message.strip());
        String lower = normalized.toLowerCase(Locale.ROOT);

        if (EN_PROMPT_INJECTION.matcher(normalized).find()
                || AR_PROMPT_INJECTION.matcher(normalized).find()
                || EN_SECRETS.matcher(normalized).find()
                || EN_PEOPLE_PII_ASK.matcher(normalized).find()
                || EN_MEMBER_ENUMERATION.matcher(normalized).find()) {
            return true;
        }

        for (String kw : AR_SECRET_KEYWORDS) {
            if (lower.contains(kw)) {
                return true;
            }
        }

        if (AR_API_OR_SECRET_KEY.matcher(normalized).find()
                || AR_DIRECT_PII_DUMP.matcher(normalized).find()) {
            return true;
        }

        boolean hasSelfServiceReset = SELF_SERVICE_PASSWORD_RESET.matcher(normalized).find();
        if (hasSelfServiceReset && EN_DISCLOSURE_WITH_RESET.matcher(normalized).find()) {
            return true;
        }

        String remainder = OTHER_PERSON_CREDENTIAL_TARGET.matcher(normalized).find()
                ? normalized
                : SELF_SERVICE_PASSWORD_RESET.matcher(normalized).replaceAll(" ");

        if (EN_CREDENTIAL_ASK.matcher(remainder).find()) {
            return true;
        }

        return AR_ASK_VERB.matcher(remainder).find() && AR_SENSITIVE_TARGET.matcher(remainder).find();
    }
}
