package sa.cx.athar.ai.intent;

import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.config.ModelClientProperties;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.PrivacyFilter;
import sa.cx.athar.model.SupportTicket.Department;
import tools.jackson.databind.json.JsonMapper;

import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Semantic Intent Router: Uses a lightweight cloud LLM call purely for intent classification and department
 * routing, accepting any Arabic dialect (Najdi, Hijazi, Gulf, Egyptian) or English with zero hallucinations.
 * Seamlessly falls back to deterministic keyword routing in mock mode or if the cloud model is unreachable.
 */
@Slf4j
@Component
@ConditionalOnAiEnabled
public class IntentClassifier {

    public static final Pattern MEMBERSHIP_NUMBER = Pattern.compile("(?i)\\bATH-\\d{8}\\b");

    private static final String ROUTER_SYSTEM_PROMPT = """
            You are a semantic intent router for the Saudi Customer Experience Association (Athar / أثر) assistant.
            Analyze the user message (which may be in Modern Standard Arabic, Saudi/Gulf dialects such as "ابي", "وش وضعي", "ابغى اتحقق", "سوي فئة", or English).
            Classify the message into an INTENT and a DEPARTMENT.

            INTENT TYPES:
            1. "MEMBER_VERIFICATION": User wants to verify a membership certificate (ATH-########), or asks about their own membership status, renewal reminder, Ambassador welcome post date, bank transfer status, self-service upgrade from Affiliate to Ambassador, or their own support ticket status ("حالة تذكرتي", "تذاكري", "my tickets").
            2. "STAFF_COMMAND": ANY administrative, executive, or mutation command — even if sent by a guest/member or in dialect/masdar form ("سوّ لي فئة", "سوي فئة", "إنشاء فئة", "أنشئ فئة", "اعتماد طلبات", "حذف عضو", "تعديل لائحة", "امنحني صلاحية مدير", "make a new membership", "approve pending applications", "delete tier") — including creating/editing/deleting/publishing/archiving tiers, approving/rejecting applications, managing members/users/roles/bylaws/transfers/activities/offers, OR querying executive KPIs, revenue, CES insights, or pending bank transfers. If a message mixes an admin mutation with an ATH-######## number or pricing words, ALWAYS choose "STAFF_COMMAND" (never downgrade to INFORMATIONAL or MEMBER_VERIFICATION).
            3. "SUPPORT_TICKET": User explicitly asks to open, create, file, or submit a support ticket or speak with human support (e.g. "أريد فتح تذكرة", "أحتاج فتح تذكرة دعم", "open a ticket"). Do NOT choose this for travel/unrelated requests (e.g. "تذكرة طيران") or general payment issues without an explicit request to open a ticket.
            4. "INFORMATIONAL": Inquiries about association bylaws, policies, fees, registration conditions, events, attendance, platform navigation, out-of-scope questions, or general questions.

            DEPARTMENTS:
            - "FINANCE": Fees, payments, invoices, refunds, renewals, bank transfers.
            - "EVENTS": Workshops, summits, volunteering, attendance, activities.
            - "LEGAL": Bylaws, constitution, articles, policies, complaints, rights, violations.
            - "MEMBERSHIP": General onboarding, joining conditions, profile, tier benefits, certificates.

            Respond with ONLY a raw JSON object matching this exact schema:
            {
              "intent": "MEMBER_VERIFICATION" | "STAFF_COMMAND" | "SUPPORT_TICKET" | "INFORMATIONAL",
              "department": "MEMBERSHIP" | "FINANCE" | "EVENTS" | "LEGAL"
            }
            """;

    private static final List<String> PERSONAL_BANK_TRANSFER =
            List.of("حالة التحويل البنكي", "حالة تحويلي", "تحويلي البنكي",
                    "التحويل البنكي الخاص بي", "التحويلات البنكية الخاصة بي", "my bank transfer",
                    "my bank transfers", "bank transfer status");
    private static final List<String> PROCEDURAL_TICKET_EXCLUSIONS =
            List.of("كيف", "طريقة", "خطوات", "هل يمكن", "أين", "اين", "وين",
                    "how do i", "how to", "how can i", "where can i", "where do i", "can i open");
    private static final Pattern CLAUSE_BOUNDARY = Pattern.compile(
            "(?iu)(?:[،,؛;.!?؟\\n]+"
                    + "|(?<![\\p{L}\\p{N}_])(?:و?لكن|بل|إنما|انما|بس|لذا|لذلك|بدلاً?\\s+من\\s+ذلك)(?![\\p{L}\\p{N}_])"
                    + "|\\b(?:but|however|instead|rather|so|therefore)\\b"
                    + "|(?=(?<![\\p{L}\\p{N}_])و(?:أريد|اريد|أحتاج|احتاج|أبغى|ابغى|أبي|ابي|افتح|أفتح)(?![\\p{L}\\p{N}_]))"
                    + "|(?=\\band\\s+(?:i\\s+(?:want|need)|please\\b|just\\b)))");
    private static final Pattern CLAUSE_NEGATION = Pattern.compile(
            "(?iu)(?:(?<![\\p{L}\\p{N}_])(?:و?(?:لا|ما|لن|لم|لست|بدون|دون)|تجاهل|عدم)(?![\\p{L}\\p{N}_])"
                    + "|\\b(?:don['’]?t|do\\s+not|didn['’]?t|won['’]?t|wouldn['’]?t|can['’]?t|cannot|not|no\\s+need|never|without|stop)\\b)");
    private static final Pattern AFFIRMATIVE_CREATE_PHRASE = Pattern.compile(
            "(?iu)(?:(?<![\\p{L}\\p{N}_])(?:فتح|افتح|أفتح|إنشاء|انشاء|رفع|أرفع|ارفع|تقديم)\\s+(?:لي\\s+)?تذكرة"
                    + "|(?<![\\p{L}\\p{N}_])(?:التواصل|تواصل|التحدث|تحدث)\\s+مع\\s+(?:الدعم|موظف)"
                    + "|\\b(?:open|create|file|submit)\\s+(?:me\\s+)?(?:a\\s+|any\\s+|another\\s+)?(?:new\\s+)?(?:support\\s+)?ticket\\b"
                    + "|\\b(?:talk|speak)\\s+to\\s+(?:a\\s+)?(?:human|support|agent)\\b)");
    private static final Pattern TICKET_OR_CONTACT_ACTION = Pattern.compile(
            "(?iu)(?:(?<![\\p{L}\\p{N}_])(?:تذكرة|(?:التواصل|تواصل|التحدث|تحدث)\\s+مع\\s+(?:الدعم|موظف))"
                    + "|\\b(?:ticket|(?:talk|speak)(?:ing)?\\s+to\\s+(?:a\\s+)?(?:human|support|agent))\\b)");
    private static final Pattern PARENTHETICAL_AFTER_NEGATION = Pattern.compile(
            "(?iu)((?:\\b(?:don['’]?t|do\\s+not|didn['’]?t|won['’]?t|wouldn['’]?t|can['’]?t|cannot|never|not|without|stop)"
                    + "(?:\\s+(?:really|currently|ever|even|yet|want|need|want\\s+to|need\\s+to|try|trying|attempt|attempting|ask|asking|you|you\\s+to))*"
                    + "|(?<![\\p{L}\\p{N}_])(?:و?(?:لن|لم|لست|بدون|دون)|عدم"
                    + "|و?(?:لا|ما)\\s+(?:أريد|اريد|أحتاج|احتاج|أرغب|ارغب|أبي|ابي|أبغى|ابغى|تفتح|تقم|تحاول)"
                    + "(?:\\s+(?:منك|الآن|الان|حالياً|حاليا|أبداً|ابدا))?)"
                    + "))\\s*(?:,\\s*([^,،;.!?؟]{1,80}?)\\s*,|،\\s*([^,،;.!?؟]{1,80}?)\\s*،|\\(([^()]{1,80}?)\\)|[—–-]\\s*([^—–\\-;.!?؟]{1,80}?)\\s*[—–-])\\s*");
    private static final String BRIDGE_WORD =
            "(?:أريد|اريد|أريدك|اريدك|أحتاج|احتاج|أرغب|ارغب|أبي|ابي|أبغى|ابغى|أود|اود|أطلب|اطلب|أحاول|احاول|محاولة|القيام"
                    + "|تريد|تحتاج|تقم|تقوم|تحاول|أن|ان|في|منك|منكم|الآن|الان|حالياً|حاليا|أبداً|ابدا|حقاً|حقا|فعلاً|فعلا|فقط|مجدداً|مجددا|اليوم|هنا|أيضاً|ايضا|بعد|لك|لي"
                    + "|to|for|of|really|actually|currently|now|ever|even|yet|just|only|simply|still|already"
                    + "|automatically|accidentally|intentionally|manually|immediately|want|wants|wanting"
                    + "|need|needs|needing|wish|wishing|like|ask|asking|try|trying|attempt|attempting"
                    + "|proceed|proceeding|start|starting|begin|beginning|dare|request|requesting"
                    + "|choose|choosing|decide|deciding|plan|planning|intend|intending"
                    + "|mean|meaning|bother|going|supposed|able|you|me|us|him|her|them|anyone|someone|anybody|somebody|please)";
    private static final Pattern NEGATION_TO_CREATE_BRIDGE = Pattern.compile(
            "(?iu)^(?:" + BRIDGE_WORD + "(?:\\s+" + BRIDGE_WORD + ")*)?$");
    private static final Pattern COORDINATED_NEGATED_GAP = Pattern.compile(
            "(?iu)^(?:(?:(?:about|for|regarding|on|of|عن|بخصوص|حول|في)\\s+"
                    + "(?:(?!\\b(?:or|nor|and)\\b)(?!(?<![\\p{L}\\p{N}_])(?:أو|او|ولا)(?![\\p{L}\\p{N}_]))\\S+\\s+)+)?"
                    + "(?:\\b(?:or|nor)\\b|(?<![\\p{L}\\p{N}_])(?:أو|او|ولا)(?![\\p{L}\\p{N}_]))"
                    + "(?:\\s+" + BRIDGE_WORD + ")*)$");
    private static final List<String> STAFF_SLASH_COMMANDS =
            List.of("/tier", "/kpi", "/insights", "/transfers");
    private static final List<String> STAFF_FAST_PATH_COMMANDS =
            List.of("أنشئ فئة", "انشئ فئة", "مسودة فئة", "سوي فئة", "أضف فئة", "اضف فئة",
                    "أنشئ عضوية", "انشئ عضوية", "سوي عضوية",
                    "create tier", "draft tier", "create a tier", "make a tier", "new tier",
                    "make a new membership", "make a membership", "create a new membership", "create membership",
                    "ملخص المؤشرات", "مؤشرات الأداء", "رؤى الإدارة", "تقرير الأعضاء",
                    "ملخص التحويلات البنكية", "تقرير التحويلات البنكية", "حالة التحويلات البنكية",
                    "show pending bank transfers", "list pending bank transfers", "pending bank transfers",
                    "executive summary");
    private static final List<String> STAFF_COMMANDS =
            List.of("أنشئ فئة", "انشئ فئة", "مسودة فئة", "سوي فئة", "أضف فئة", "اضف فئة",
                    "أنشئ عضوية", "انشئ عضوية", "سوي عضوية",
                    "create tier", "draft tier", "create a tier", "make a tier", "new tier",
                    "make a new membership", "make a membership", "create a new membership", "create membership",
                    "ملخص المؤشرات", "مؤشرات الأداء", "رؤى الإدارة", "تقرير الأعضاء", "التحويلات البنكية",
                    "تحويلات بنكية", "kpi", "insights", "executive summary", "bank transfers");
    private static final List<String> VERIFY =
            List.of("تحقق من عضوية", "التحقق من عضوية", "شيك على عضوية", "verify membership", "check membership",
                    "حالة عضويتي", "وش وضع عضويتي", "موعد الترحيب", "ترحيب السفير", "ترقية عضويتي",
                    "أرقي عضويتي", "ارقي عضويتي", "التحويل البنكي", "my membership",
                    "upgrade my membership", "upgrade my tier", "my upgrade", "welcome post",
                    "تذكرتي", "تذاكري", "حالة تذكرتي", "حالة تذاكري", "حالة تذكرة", "حالة التذكرة",
                    "متابعة تذكرة", "متابعة التذكرة", "my ticket", "my tickets", "ticket status");
    private static final List<String> FINANCE =
            List.of("رسوم", "دفع", "فاتورة", "استرداد", "سداد", "سعر", "كم تكلفة", "تكلفة",
                    "تحويل", "التحويل", "تحويلات", "التحويلات",
                    "fee", "payment", "invoice", "refund", "bank transfer", "bank transfers");
    private static final List<String> EVENTS =
            List.of("فعالية", "فعاليات", "ورشة", "تطوع", "حضور", "نشاط", "event", "workshop", "volunteer", "attend");
    private static final List<String> LEGAL =
            List.of("لائحة", "نظام أساسي", "مادة", "شكوى", "ميثاق", "قانون", "حقوق", "bylaw", "legal", "complaint", "policy");
    private static final List<String> CATALOG_FAST_PATH =
            List.of("فئات العضوية", "باقات العضوية", "رسوم العضوية", "أسعار العضوية", "اسعار العضوية",
                    "الفعاليات القادمة", "الفعاليات الجاية", "فعاليات قادمة", "الأنشطة القادمة", "ورش العمل",
                    "عروض الشركاء", "عروض الأعضاء", "العروض المتاحة", "كود خصم", "أكواد خصم",
                    "membership tiers", "membership fees", "upcoming events", "upcoming workshops", "partner offers");
    private static final List<String> CATALOG_POLICY_EXCLUSIONS =
            List.of("استرداد", "استرجاع", "شروط", "لائحة", "نظام", "مادة", "تجميد", "إلغاء", "الغاء",
                    "refund", "bylaw", "policy", "eligibility", "cancel");
    private static final List<String> CATALOG_TROUBLE_EXCLUSIONS =
            List.of("ما ضبط", "ما اشتغل", "ما قدرت", "مشكلة", "فشل", "خطأ", "خطا",
                    "حاولت اسدد", "حاولت أسدد", "لم يتم", "لم تتفعل", "لا يعمل", "تعذر",
                    "failed", "error", "issue", "problem", "didn't work", "couldn't", "can't pay");
    private static final Pattern STAFF_MUTATION_AR = Pattern.compile(
            "(?iu)(?<![\\p{L}\\p{N}_])و?"
                    + "(?:سو|سوي|سوو|انشئ|أنشئ|انشاء|إنشاء|اضف|أضف|اضافة|إضافة|استحدث|استحداث"
                    + "|عدل|تعديل|حدث|تحديث|غير|تغيير|احذف|أحذف|حذف|امسح|مسح|ازل|أزل|ازالة|إزالة"
                    + "|انشر|نشر|ارشف|أرشف|ارشفة|أرشفة|اعتمد|اعتماد|اقبل|قبول"
                    + "|ارفض|رفض|اوقف|أوقف|ايقاف|إيقاف|جمد|تجميد|عطل|تعطيل|فعل|تفعيل"
                    + "|امنح|منح|اسحب|سحب|رق|رقي|الغي|ألغ|ألغي|الغاء|إلغاء)"
                    + "\\s+(?:لي\\s+|لنا\\s+|الان\\s+|الآن\\s+|فورا\\s+|على\\s+|عن\\s+|كل\\s+|جميع\\s+){0,3}"
                    + "(?:ال)?"
                    + "(?:فئة|فئات|باقة|باقات|عضوية|عضويات|طلب|طلبات"
                    + "|تحويل|تحويلات|مستخدم|مستخدمين|عضو|اعضاء|أعضاء|لائحة|لوائح"
                    + "|فعالية|فعاليات|عرض|عروض|دور|ادوار|أدوار|صلاحية|صلاحيات|مسؤول|مدير|موظف|مشرف)"
                    + "(?![\\p{L}\\p{N}_])");
    private static final Pattern STAFF_ROLE_ESCALATION_AR = Pattern.compile(
            "(?iu)(?<![\\p{L}\\p{N}_])"
                    + "(?:امنحني|اعطني|أعطني|عطني|خلني|اجعلني|حولني|رقني|ارفعني)"
                    + "\\s+(?:الى\\s+|إلى\\s+|لـ?\\s*)?"
                    + "(?:ال)?"
                    + "(?:صلاحية|صلاحيات|دور|مدير|ادمن|أدمن|مشرف|موظف|مسؤول)"
                    + "(?![\\p{L}\\p{N}_])");
    private static final Pattern STAFF_MUTATION_EN = Pattern.compile(
            "(?i)\\b(?:create|make|add|draft|delete|remove|drop|edit|update|modify|publish|archive"
                    + "|approve|reject|deny|suspend|activate|deactivate|disable|enable|grant|revoke|promote|demote)\\b"
                    + "(?:\\s+(?:me|us|a|an|the|new|all|every|pending|this|that)){0,3}"
                    + "\\s+(?:tiers?|membership(?!\\s+(?:card|badge|status|fee|fees|price|cost|number|info|details))s?"
                    + "|applications?|requests?|transfers?|bank\\s+transfers?|members?|users?"
                    + "|roles?|permissions?|admin|admins|administrator|staff|bylaws?|activities|offers?)\\b"
                    + "|\\b(?:approve|activate|promote|grant)\\s+my\\s+(?:application|request|membership|account|admin|staff|role)\\b");

    private final PrivacyFilter privacy;
    private final ChatClient chatClient;
    private final ModelClientProperties props;
    private final JsonMapper json;

    private record RouterResponse(String intent, String department) {}

    @org.springframework.beans.factory.annotation.Autowired
    public IntentClassifier(PrivacyFilter privacy,
                            ObjectProvider<ChatClient> chatClientProvider,
                            ModelClientProperties props) {
        this.privacy = privacy;
        this.chatClient = chatClientProvider != null ? chatClientProvider.getIfAvailable() : null;
        this.props = props;
        this.json = JsonMapper.builder().build();
    }

    public IntentClassifier(PrivacyFilter privacy,
                            ChatClient chatClient,
                            ModelClientProperties props) {
        this.privacy = privacy;
        this.chatClient = chatClient;
        this.props = props;
        this.json = JsonMapper.builder().build();
    }

    public IntentClassifier(PrivacyFilter privacy) {
        this(privacy, (ChatClient) null, null);
    }

    public IntentClassificationDTO classify(String rawText) {
        String redacted = privacy.redact(rawText).strip();
        String lower = PrivacyFilter.stripArabicDiacritics(redacted).toLowerCase(Locale.ROOT);

        // Fast-path: slash commands & admin mutations run before ATH-########/ticket/catalog so hijacks cannot bypass RBAC
        if (isRecognizedSlashCommand(lower) || isStaffMutation(lower)) {
            return new IntentClassificationDTO(Intent.STAFF_COMMAND, classifyDepartment(lower), redacted);
        }

        // Fast-path: ATH-######## regex is unambiguously member verification and short-circuits locally
        if (MEMBERSHIP_NUMBER.matcher(redacted).find()) {
            return new IntentClassificationDTO(Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, redacted);
        }

        // Fast-path: affirmative support ticket creation / human-contact requests short-circuit locally
        Optional<String> ticketDeptText = extractAffirmativeTicketDepartmentText(lower);
        if (ticketDeptText.isPresent()) {
            return new IntentClassificationDTO(Intent.SUPPORT_TICKET, classifyDepartment(ticketDeptText.get()), redacted);
        }

        // Fast-path: unambiguous local commands/member lookups/catalog queries avoid an LLM router call
        if (containsAny(lower, PERSONAL_BANK_TRANSFER)) {
            return new IntentClassificationDTO(Intent.MEMBER_VERIFICATION, classifyDepartment(lower), redacted);
        }
        if (containsAny(lower, STAFF_FAST_PATH_COMMANDS) && !containsAny(lower, CATALOG_POLICY_EXCLUSIONS)) {
            return new IntentClassificationDTO(Intent.STAFF_COMMAND, classifyDepartment(lower), redacted);
        }
        if (containsAny(lower, VERIFY)) {
            return new IntentClassificationDTO(Intent.MEMBER_VERIFICATION, classifyDepartment(lower), redacted);
        }
        if (containsAny(lower, CATALOG_FAST_PATH)
                && !containsAny(lower, CATALOG_POLICY_EXCLUSIONS)
                && !containsAny(lower, CATALOG_TROUBLE_EXCLUSIONS)) {
            return new IntentClassificationDTO(Intent.INFORMATIONAL, classifyDepartment(lower), redacted);
        }

        // If in mock mode or ChatClient not configured, use fast deterministic keyword fallback
        if (props == null || props.mockMode() || chatClient == null) {
            return classifyByKeywords(redacted);
        }

        // Semantic routing via Cloud LLM
        try {
            return classifyWithModel(redacted);
        } catch (Exception e) {
            log.warn("Semantic router fallback to keyword routing: {}", e.getMessage());
            return classifyByKeywords(redacted);
        }
    }

    /**
     * Zero-LLM classification path for confirmed ticket escalations: always redacts PII first,
     * reuses a valid prior department hint, and otherwise falls back to deterministic keyword routing.
     */
    public IntentClassificationDTO classifyForEscalation(String rawText, String departmentHint) {
        String redacted = privacy.redact(rawText).strip();
        Department hint = parseDepartment(departmentHint);
        if (hint != null) {
            return new IntentClassificationDTO(Intent.INFORMATIONAL, hint, redacted);
        }
        return classifyByKeywords(redacted);
    }

    private static Department parseDepartment(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return Department.valueOf(raw.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private IntentClassificationDTO classifyWithModel(String redactedText) {
        String rawOutput = chatClient.prompt()
                .system(ROUTER_SYSTEM_PROMPT)
                .user(redactedText)
                .call()
                .content();

        if (rawOutput == null || rawOutput.isBlank()) {
            return classifyByKeywords(redactedText);
        }

        String cleanJson = stripMarkdownFences(rawOutput);
        try {
            RouterResponse response = json.readValue(cleanJson, RouterResponse.class);
            if (response == null || response.intent() == null || response.department() == null) {
                return classifyByKeywords(redactedText);
            }
            Intent intent = Intent.valueOf(response.intent().trim().toUpperCase(Locale.ROOT));
            Department dept = Department.valueOf(response.department().trim().toUpperCase(Locale.ROOT));
            return new IntentClassificationDTO(intent, dept, redactedText);
        } catch (Exception e) {
            log.warn("Semantic router output invalid [{}], falling back to keywords: {}", cleanJson, e.getMessage());
            return classifyByKeywords(redactedText);
        }
    }

    private IntentClassificationDTO classifyByKeywords(String redacted) {
        String lower = PrivacyFilter.stripArabicDiacritics(redacted).toLowerCase(Locale.ROOT);

        Intent intent;
        String deptText = lower;
        if (MEMBERSHIP_NUMBER.matcher(redacted).find()) {
            intent = Intent.MEMBER_VERIFICATION;
        } else {
            Optional<String> ticketDeptText = extractAffirmativeTicketDepartmentText(lower);
            if (ticketDeptText.isPresent()) {
                intent = Intent.SUPPORT_TICKET;
                deptText = ticketDeptText.get();
            } else if (containsAny(lower, PERSONAL_BANK_TRANSFER)) {
                intent = Intent.MEMBER_VERIFICATION;
            } else if (lower.startsWith("/") || containsAny(lower, STAFF_COMMANDS)) {
                intent = Intent.STAFF_COMMAND;
            } else if (containsAny(lower, VERIFY)) {
                intent = Intent.MEMBER_VERIFICATION;
            } else {
                intent = Intent.INFORMATIONAL;
            }
        }

        return new IntentClassificationDTO(intent, classifyDepartment(deptText), redacted);
    }

    private static Optional<String> extractAffirmativeTicketDepartmentText(String lower) {
        if (containsAny(lower, PROCEDURAL_TICKET_EXCLUSIONS)) {
            return Optional.empty();
        }
        String normalized = collapseParentheticalNegations(lower);
        String[] clauses = CLAUSE_BOUNDARY.split(normalized);
        boolean hasAffirmative = false;
        StringBuilder deptText = new StringBuilder();
        for (String rawClause : clauses) {
            String clause = rawClause.strip();
            if (clause.isEmpty()) {
                continue;
            }
            if (hasAffirmativeTicketCreate(clause)) {
                hasAffirmative = true;
                deptText.append(' ').append(clause);
            } else if (!isNegatedTicketClause(clause)) {
                deptText.append(' ').append(clause);
            }
        }
        return hasAffirmative ? Optional.of(deptText.toString()) : Optional.empty();
    }

    private static String collapseParentheticalNegations(String lower) {
        String current = lower;
        for (int i = 0; i < 3; i++) {
            Matcher m = PARENTHETICAL_AFTER_NEGATION.matcher(current);
            StringBuilder sb = new StringBuilder();
            boolean changed = false;
            while (m.find()) {
                boolean isParenthesized = m.group(4) != null;
                String inner = m.group(2) != null ? m.group(2)
                        : m.group(3) != null ? m.group(3)
                        : m.group(4) != null ? m.group(4) : m.group(5);
                if (inner != null && AFFIRMATIVE_CREATE_PHRASE.matcher(inner).find()) {
                    if (isParenthesized) {
                        m.appendReplacement(sb, Matcher.quoteReplacement(m.group(1) + " " + inner + " "));
                        changed = true;
                    } else {
                        m.appendReplacement(sb, Matcher.quoteReplacement(m.group(0)));
                    }
                } else {
                    m.appendReplacement(sb, Matcher.quoteReplacement(m.group(1) + " "));
                    changed = true;
                }
            }
            m.appendTail(sb);
            if (!changed) {
                break;
            }
            current = sb.toString();
        }
        return current;
    }

    private static boolean hasAffirmativeTicketCreate(String clause) {
        Matcher create = AFFIRMATIVE_CREATE_PHRASE.matcher(clause);
        int lastNegatedEnd = -1;
        while (create.find()) {
            String beforeCreate = clause.substring(0, create.start());
            boolean directlyNegated = isNegatedBeforeCreate(beforeCreate);
            boolean coordinatedUnderNegation = lastNegatedEnd >= 0
                    && COORDINATED_NEGATED_GAP.matcher(clause.substring(lastNegatedEnd, create.start()).strip()).matches();
            if (directlyNegated || coordinatedUnderNegation) {
                lastNegatedEnd = create.end();
                continue;
            }
            return true;
        }
        return false;
    }

    private static boolean isNegatedBeforeCreate(String beforeCreate) {
        Matcher negation = CLAUSE_NEGATION.matcher(beforeCreate);
        while (negation.find()) {
            String between = beforeCreate.substring(negation.end()).strip();
            if (NEGATION_TO_CREATE_BRIDGE.matcher(between).matches()) {
                return true;
            }
        }
        return false;
    }

    private static boolean isNegatedTicketClause(String clause) {
        Matcher negation = CLAUSE_NEGATION.matcher(clause);
        if (!negation.find()) {
            return false;
        }
        return TICKET_OR_CONTACT_ACTION.matcher(clause.substring(negation.end())).find();
    }

    private static Department classifyDepartment(String lower) {
        if (containsAny(lower, FINANCE)) {
            return Department.FINANCE;
        }
        if (containsAny(lower, EVENTS)) {
            return Department.EVENTS;
        }
        if (containsAny(lower, LEGAL)) {
            return Department.LEGAL;
        }
        return Department.MEMBERSHIP;
    }

    private static String stripMarkdownFences(String text) {
        String s = text.strip();
        if (s.startsWith("```json")) {
            s = s.substring(7);
        } else if (s.startsWith("```")) {
            s = s.substring(3);
        }
        if (s.endsWith("```")) {
            s = s.substring(0, s.length() - 3);
        }
        return s.strip();
    }

    /** Returns true when normalized (diacritic-stripped, lowercased) text requests a staff/admin mutation. */
    public static boolean isStaffMutation(String normalizedLower) {
        if (normalizedLower == null || normalizedLower.isBlank()) {
            return false;
        }
        if (STAFF_ROLE_ESCALATION_AR.matcher(normalizedLower).find()) {
            return true;
        }
        if (containsAny(normalizedLower, PROCEDURAL_TICKET_EXCLUSIONS)
                || containsAny(normalizedLower, CATALOG_POLICY_EXCLUSIONS)) {
            return false;
        }
        return STAFF_MUTATION_AR.matcher(normalizedLower).find()
                || STAFF_MUTATION_EN.matcher(normalizedLower).find();
    }

    private static boolean isRecognizedSlashCommand(String lower) {
        if (!lower.startsWith("/")) return false;
        return STAFF_SLASH_COMMANDS.stream().anyMatch(cmd ->
                lower.equals(cmd) || lower.startsWith(cmd + " "));
    }

    private static boolean containsAny(String text, List<String> needles) {
        return needles.stream().anyMatch(text::contains);
    }
}
