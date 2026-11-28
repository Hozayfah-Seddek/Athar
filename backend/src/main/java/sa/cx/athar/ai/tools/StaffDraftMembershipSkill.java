package sa.cx.athar.ai.tools;

import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.tool.annotation.Tool;
import org.springframework.ai.tool.annotation.ToolParam;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.config.ModelClientProperties;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.skill.Skill;
import sa.cx.athar.ai.skill.SkillDispatcher;
import sa.cx.athar.ai.skill.annotation.RequiresRole;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.PaymentRepository;
import sa.cx.athar.service.KpiService;
import sa.cx.athar.service.MembershipService;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Admin & Insights Agent (وكيل الإدارة والرؤى):
 * 1) Queries live executive KPIs & pending bank transfers (works in both mock and live LLM modes).
 * 2) Drafts new membership tiers as DRAFT/PRIVATE for human review.
 */
@Slf4j
@Component
@ConditionalOnAiEnabled
@RequiresRole("ROLE_STAFF")
public class StaffDraftMembershipSkill implements Skill {

    public static final String AGENT_ROLE = "INSIGHTS_AGENT";

    private static final String EXTRACT_PREFILL_PROMPT = """
            Extract membership tier fields from the staff request.
            Return ONLY raw JSON matching this schema (use null for any field not explicitly stated; NEVER invent a price or duration):
            {
              "code": "UPPERCASE_CODE or null",
              "nameAr": "Arabic name or null",
              "nameEn": "English name or null",
              "feeSar": integer or null,
              "durationMonths": integer or null,
              "audience": "INDIVIDUAL" or "COMPANY" or null
            }
            Rules:
            - If an English name is provided and no code is specified, derive a short uppercase code matching [A-Z][A-Z0-9_]{1,39}.
            - Do not translate a provided English name into Arabic or vice versa; fill only the language(s) provided.
            """;

    private static final Pattern QUOTED_TIER_CMD = Pattern.compile(
            "(?i)(?:create|draft)\\s+tier\\s+([A-Z][A-Z0-9_]{1,39})\\s+\"([^\"]+)\"\\s+\"([^\"]+)\"(?:\\s+(\\d++(?:\\.\\d++)?+)(?!\\s*(?:months?|شهر|أشهر|اشهر|شهور)\\b))?");
    private static final Pattern EN_NAME_PATTERN = Pattern.compile(
            "(?i)(?:called|named|name\\s+is)\\s+[\"“]?([A-Za-z0-9][A-Za-z0-9 _+-]{0,60}?)(?=[\"”]|\\s*(?:,|\\.|\\b(?:priced|price|costing|for|at|with|duration|months?|sar|riyals?|audience|individual|company|companies)\\b|\\d+(?:\\.\\d+)?\\s*(?:sar|riyal|riyals|ريال|months?|شهر|أشهر|اشهر|شهور)\\b|$))");
    private static final Pattern AR_NAME_PATTERN = Pattern.compile(
            "(?:اسمها|باسم|تسمى|تُسمى|بعنوان)\\s+[\"«]?([\\p{IsArabic}A-Za-z0-9\\s_+-]{2,60}?)(?=[\"»]|\\s*(?:,|\\.|بسعر|برسوم|سعرها|سعر|رسوم|لمدة|مدة|للشركات|للأفراد|ريال|\\d+(?:\\.\\d+)?\\s*(?:sar|riyal|riyals|ريال|months?|شهر|أشهر|اشهر|شهور)\\b|$))");
    private static final Pattern FEE_PATTERN = Pattern.compile(
            "(?i)(?:priced\\s*(?:at)?|price\\s*(?:is|of)?|costing|بسعر|برسوم|سعرها|رسومها|بـ)\\s*(\\d+(?:\\.\\d+)?)\\b|\\b(\\d+(?:\\.\\d+)?)\\s*(?:sar|riyal|riyals|ريال)");
    private static final Pattern DURATION_PATTERN = Pattern.compile(
            "(?i)(\\d+)\\s*(?:months?|شهر|أشهر|اشهر|شهور)\\b");
    private static final Pattern EXPLICIT_CODE_PATTERN = Pattern.compile(
            "(?i)\\b(?:code|رمز)\\s*[:=]?\\s*([A-Z][A-Z0-9_]{1,39})\\b");
    private static final Pattern ARABIC_CHARS = Pattern.compile("\\p{IsArabic}");
    private static final BigDecimal MAX_FEE_SAR = BigDecimal.valueOf(Integer.MAX_VALUE / 100);

    public record DraftResult(UUID tierId, String code, String status, String visibility, String editUrl) {}

    public record TierFormPrefill(
            String code,
            String nameAr,
            String nameEn,
            Integer feeSar,
            Integer durationMonths,
            String audience
    ) {}

    private final MembershipService membership;
    private final ChatClient chatClient;
    private final ModelClientProperties props;
    private final KpiService kpis;
    private final PaymentRepository payments;
    private final JsonMapper json = JsonMapper.builder().build();

    @Value("classpath:ai/prompts/staff-command-ar.st")
    private Resource staffPrompt;

    @org.springframework.beans.factory.annotation.Autowired
    public StaffDraftMembershipSkill(MembershipService membership,
                                    ObjectProvider<ChatClient> chatClientProvider,
                                    ModelClientProperties props,
                                    @org.springframework.beans.factory.annotation.Autowired(required = false) KpiService kpis,
                                    @org.springframework.beans.factory.annotation.Autowired(required = false) PaymentRepository payments) {
        this.membership = membership;
        this.chatClient = chatClientProvider != null ? chatClientProvider.getIfAvailable() : null;
        this.props = props;
        this.kpis = kpis;
        this.payments = payments;
    }

    public StaffDraftMembershipSkill(MembershipService membership,
                                    ChatClient chatClient,
                                    ModelClientProperties props) {
        this(membership, chatClient, props, null, null);
    }

    public StaffDraftMembershipSkill(MembershipService membership,
                                    ChatClient chatClient,
                                    ModelClientProperties props,
                                    KpiService kpis,
                                    PaymentRepository payments) {
        this.membership = membership;
        this.chatClient = chatClient;
        this.props = props;
        this.kpis = kpis;
        this.payments = payments;
    }

    @Override
    public String getName() {
        return "STAFF_COMMAND";
    }

    @Override
    public String getDescription() {
        return "Admin & Insights Agent: live executive KPIs, bank transfers summary, and drafting membership tiers";
    }

    @Override
    public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
        String text = c.redactedText();
        boolean isArabic = SkillDispatcher.isArabicText(text);
        if (!isDraftTierCommand(text) && isInsightsQuery(text) && kpis != null) {
            return new ChatResponseDTO(
                    buildExecutiveInsightsText(),
                    List.of("/admin"),
                    c.intent().name(),
                    c.department().name(),
                    null,
                    false,
                    "/admin",
                    isArabic ? "لوحة العمليات والمؤشرات" : "Admin Dashboard",
                    false,
                    false,
                    AGENT_ROLE
            );
        }
        TierFormPrefill prefill = extractTierPrefill(text);
        String targetUrl = buildCreateTierUrl(prefill);
        String summary = buildPrefillReply(prefill, isArabic);
        return new ChatResponseDTO(
                summary,
                List.of("/admin/tiers"),
                c.intent().name(),
                c.department().name(),
                null,
                false,
                targetUrl,
                isArabic ? "إنشاء فئة عضوية جديدة" : "New Membership Tier",
                true,
                false,
                AGENT_ROLE
        );
    }

    private TierFormPrefill extractTierPrefill(String rawText) {
        TierFormPrefill fallback = parseTierFields(rawText);
        if (props == null || props.mockMode() || chatClient == null) {
            return fallback;
        }
        try {
            String raw = chatClient.prompt()
                    .system(EXTRACT_PREFILL_PROMPT)
                    .user(rawText)
                    .call()
                    .content();
            if (raw != null && !raw.isBlank()) {
                String clean = stripMarkdownFences(raw);
                TierFormPrefill parsed = json.readValue(clean, TierFormPrefill.class);
                if (parsed != null) {
                    return mergePrefills(parsed, fallback);
                }
            }
        } catch (Exception e) {
            log.debug("LLM tier prefill extraction fell back to regex parser: {}", e.getMessage());
        }
        return fallback;
    }

    static TierFormPrefill parseTierFields(String rawText) {
        if (rawText == null || rawText.isBlank()) {
            return new TierFormPrefill(null, null, null, null, null, null);
        }
        String text = normaliseDigits(rawText.strip());

        Matcher quoted = QUOTED_TIER_CMD.matcher(text);
        if (quoted.find()) {
            String code = sanitizeCode(quoted.group(1));
            String nameAr = cleanName(quoted.group(2));
            String nameEn = cleanName(quoted.group(3));
            Integer fee = parseSafeFeeSar(quoted.group(4));
            if (fee == null) {
                fee = extractFee(text);
            }
            String audience = detectAudience(text);
            return new TierFormPrefill(code, nameAr, nameEn, fee, extractDuration(text), audience);
        }

        String code = null;
        Matcher codeMatcher = EXPLICIT_CODE_PATTERN.matcher(text);
        if (codeMatcher.find()) {
            code = sanitizeCode(codeMatcher.group(1));
        }

        String nameAr = null;
        String nameEn = null;
        Matcher enName = EN_NAME_PATTERN.matcher(text);
        if (enName.find()) {
            nameEn = cleanName(enName.group(1));
        }
        Matcher arName = AR_NAME_PATTERN.matcher(text);
        if (arName.find()) {
            String candidate = cleanName(arName.group(1));
            if (candidate != null) {
                if (ARABIC_CHARS.matcher(candidate).find()) {
                    nameAr = candidate;
                } else if (nameEn == null) {
                    nameEn = candidate;
                }
            }
        }

        if (code == null && nameEn != null) {
            code = deriveCodeFromEnglish(nameEn);
        }

        Integer feeSar = extractFee(text);

        return new TierFormPrefill(code, nameAr, nameEn, feeSar, extractDuration(text), detectAudience(text));
    }

    private static TierFormPrefill mergePrefills(TierFormPrefill primary, TierFormPrefill fallback) {
        String code = sanitizeCode(primary.code()) != null ? sanitizeCode(primary.code()) : fallback.code();
        String nameAr = cleanName(primary.nameAr()) != null ? cleanName(primary.nameAr()) : fallback.nameAr();
        String nameEn = cleanName(primary.nameEn()) != null ? cleanName(primary.nameEn()) : fallback.nameEn();
        if (code == null && nameEn != null) {
            code = deriveCodeFromEnglish(nameEn);
        }
        Integer feeSar = primary.feeSar() != null && primary.feeSar() >= 0 ? primary.feeSar() : fallback.feeSar();
        Integer duration = primary.durationMonths() != null && primary.durationMonths() >= 1 && primary.durationMonths() <= 120
                ? primary.durationMonths()
                : fallback.durationMonths();
        String audience = ("COMPANY".equalsIgnoreCase(primary.audience()) || "INDIVIDUAL".equalsIgnoreCase(primary.audience()))
                ? primary.audience().toUpperCase(Locale.ROOT)
                : fallback.audience();
        return new TierFormPrefill(code, nameAr, nameEn, feeSar, duration, audience);
    }

    private static String buildCreateTierUrl(TierFormPrefill p) {
        UriComponentsBuilder b = UriComponentsBuilder.fromPath("/admin/tiers").queryParam("create", "1");
        if (p.code() != null) b.queryParam("code", encodeQueryValue(p.code()));
        if (p.nameAr() != null) b.queryParam("nameAr", encodeQueryValue(p.nameAr()));
        if (p.nameEn() != null) b.queryParam("nameEn", encodeQueryValue(p.nameEn()));
        if (p.feeSar() != null) b.queryParam("feeSar", p.feeSar());
        if (p.durationMonths() != null) b.queryParam("durationMonths", p.durationMonths());
        if (p.audience() != null) b.queryParam("audience", encodeQueryValue(p.audience()));
        return b.build(true).toUriString();
    }

    private static String encodeQueryValue(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }

    private static String buildPrefillReply(TierFormPrefill p, boolean isArabic) {
        List<String> filled = new ArrayList<>();
        if (p.nameAr() != null) filled.add((isArabic ? "الاسم بالعربية: " : "Arabic name: ") + p.nameAr());
        if (p.nameEn() != null) filled.add((isArabic ? "الاسم بالإنجليزية: " : "English name: ") + p.nameEn());
        if (p.code() != null) filled.add((isArabic ? "الرمز: " : "Code: ") + p.code());
        if (p.feeSar() != null) filled.add((isArabic ? "الرسوم: " : "Fee: ") + p.feeSar() + (isArabic ? " ر.س" : " SAR"));
        if (p.durationMonths() != null) filled.add((isArabic ? "المدة: " : "Duration: ") + p.durationMonths() + (isArabic ? " شهراً" : " months"));
        if (p.audience() != null) filled.add((isArabic ? "الجمهور: " : "Audience: ") + p.audience());

        if (filled.isEmpty()) {
            return isArabic
                    ? "جارٍ فتح نموذج إنشاء فئة عضوية جديدة لتعبئة البيانات…"
                    : "Opening the New Membership Tier form for you to fill in the details…";
        }
        String bullets = filled.stream()
                .map(item -> "• " + item)
                .reduce((a, b) -> a + "\n" + b)
                .orElse("");
        return isArabic
                ? "تم تجهيز نموذج الفئة الجديدة بالبيانات التالية:\n" + bullets + "\n\nأكمل أي حقول ناقصة وراجعها قبل الإنشاء."
                : "Prefilled the New Membership Tier form with:\n" + bullets + "\n\nReview and complete any remaining fields before creating.";
    }

    private static Integer extractFee(String text) {
        Matcher feeMatcher = FEE_PATTERN.matcher(text);
        if (!feeMatcher.find()) return null;
        String numStr = feeMatcher.group(1) != null ? feeMatcher.group(1) : feeMatcher.group(2);
        return parseSafeFeeSar(numStr);
    }

    private static Integer parseSafeFeeSar(String raw) {
        if (raw == null || raw.isBlank()) return null;
        try {
            BigDecimal val = new BigDecimal(raw.strip()).setScale(0, RoundingMode.HALF_UP);
            if (val.compareTo(BigDecimal.ZERO) < 0 || val.compareTo(MAX_FEE_SAR) > 0) {
                return null;
            }
            return val.intValueExact();
        } catch (NumberFormatException | ArithmeticException e) {
            return null;
        }
    }

    private static Integer extractDuration(String text) {
        Matcher m = DURATION_PATTERN.matcher(text);
        if (!m.find()) return null;
        try {
            int months = Integer.parseInt(m.group(1));
            return months >= 1 && months <= 120 ? months : null;
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private static String detectAudience(String text) {
        String lower = text.toLowerCase(Locale.ROOT);
        if (lower.contains("company") || lower.contains("companies") || lower.contains("corporate")
                || lower.contains("organization") || lower.contains("شركات") || lower.contains("منشآت")
                || lower.contains("منشأة") || lower.contains("شركة")) {
            return "COMPANY";
        }
        if (lower.contains("individual") || lower.contains("أفراد") || lower.contains("افراد") || lower.contains("فرد")) {
            return "INDIVIDUAL";
        }
        return null;
    }

    private static String sanitizeCode(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String clean = raw.strip().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9_]", "_");
        clean = clean.replaceAll("^_+|_+$", "").replaceAll("_+", "_");
        if (clean.length() < 2 || !Character.isLetter(clean.charAt(0))) return null;
        return clean.length() > 40 ? clean.substring(0, 40) : clean;
    }

    private static String deriveCodeFromEnglish(String nameEn) {
        return sanitizeCode(nameEn.replaceAll("[\\s-]+", "_"));
    }

    private static String cleanName(String raw) {
        if (raw == null) return null;
        String s = raw.strip();
        return s.isEmpty() ? null : (s.length() > 120 ? s.substring(0, 120) : s);
    }

    private static String stripMarkdownFences(String text) {
        String s = text.strip();
        if (s.startsWith("```json")) s = s.substring(7);
        else if (s.startsWith("```")) s = s.substring(3);
        if (s.endsWith("```")) s = s.substring(0, s.length() - 3);
        return s.strip();
    }

    private static String normaliseDigits(String s) {
        StringBuilder out = new StringBuilder(s.length());
        for (char c : s.toCharArray()) {
            if (c >= '\u0660' && c <= '\u0669') out.append((char) ('0' + c - '\u0660'));
            else if (c >= '\u06F0' && c <= '\u06F9') out.append((char) ('0' + c - '\u06F0'));
            else out.append(c);
        }
        return out.toString();
    }

    @Tool(description = "Get live executive KPI snapshot, active members, revenue in SAR, CES average, open tickets, and pending bank transfers.")
    public String getExecutiveInsights() {
        requireStaff();
        return buildExecutiveInsightsText();
    }

    @Tool(description = "Create a new membership tier in DRAFT/PRIVATE status for staff review. Returns the edit URL.")
    public DraftResult createDraftTier(
            @ToolParam(description = "Unique uppercase code, e.g. CORPORATE") String code,
            @ToolParam(description = "Arabic display name") String nameAr,
            @ToolParam(description = "English display name") String nameEn,
            @ToolParam(description = "Annual fee in SAR (whole riyals)") int annualFeeSar) {
        return createDraftTierWithOptions(code, nameAr, nameEn, annualFeeSar, 12, "INDIVIDUAL");
    }

    @Tool(description = "Create a new membership tier in DRAFT/PRIVATE status with duration in months and target audience (INDIVIDUAL or COMPANY).")
    public DraftResult createDraftTierWithOptions(
            @ToolParam(description = "Unique uppercase code, e.g. PARTNER_ORG") String code,
            @ToolParam(description = "Arabic display name") String nameAr,
            @ToolParam(description = "English display name") String nameEn,
            @ToolParam(description = "Annual fee in SAR (whole riyals)") int annualFeeSar,
            @ToolParam(description = "Duration in months, e.g. 12") int durationMonths,
            @ToolParam(description = "Audience: INDIVIDUAL or COMPANY") String audience) {
        requireStaff(); // defence in depth: dispatcher and controller gate STAFF_COMMAND
        Member.AccountType parsedAudience = "COMPANY".equalsIgnoreCase(audience)
                ? Member.AccountType.COMPANY
                : Member.AccountType.INDIVIDUAL;
        MembershipTier t = membership.createDraftTier(
                code.strip().toUpperCase(Locale.ROOT), nameAr, nameEn, annualFeeSar * 100, parsedAudience, durationMonths);
        return new DraftResult(t.getId(), t.getCode(), t.getStatus().name(), t.getVisibility().name(),
                "/admin/tiers/" + t.getId());
    }

    private String buildExecutiveInsightsText() {
        if (kpis == null) {
            return "خدمة المؤشرات غير متاحة حالياً.";
        }
        KpiSnapshotDTO snap = kpis.current();
        long pendingTransfers = payments != null
                ? payments.countByPaymentMethodAndStatus(Payment.PaymentMethod.BANK_TRANSFER, Payment.Status.INITIATED)
                : 0L;
        long revenueSar = snap.annualRevenueHalalas() / 100L;
        String cesDisplay = snap.ces30dAverage() == null ? "—" : String.format(Locale.ROOT, "%.1f / 7", snap.ces30dAverage());
        return """
                ملخص المؤشرات التنفيذية الحية (وكيل الإدارة والرؤى):
                • الأعضاء النشطون: %d عضو (بانتظار المراجعة: %d · بانتظار السداد: %d)
                • الإيراد السنوي التقديري: %d ريال سعودي
                • متوسط سهولة التجربة (CES - آخر 30 يوماً): %s (%d تقييم)
                • تذاكر الدعم المفتوحة: %d (عالية الأولوية: %d)
                • التحويلات البنكية المعلقة للتحقق: %d
                • أعضاء قريبو الانتهاء (خلال 30 يوماً): %d · حضور الفعاليات (30 يوماً): %d"""
                .formatted(
                        snap.activeMembers(),
                        snap.pendingReview(),
                        snap.pendingApplications(),
                        revenueSar,
                        cesDisplay,
                        snap.ces30dResponses(),
                        snap.openTickets(),
                        snap.highPriorityTickets(),
                        pendingTransfers,
                        snap.expiringSoonMembers(),
                        snap.attendance30d());
    }

    private static boolean isDraftTierCommand(String text) {
        if (text == null) return false;
        String lower = text.toLowerCase(Locale.ROOT).strip();
        return lower.startsWith("/tier")
                || lower.contains("أنشئ فئة") || lower.contains("انشئ فئة")
                || lower.contains("مسودة فئة") || lower.contains("سوي فئة")
                || lower.contains("أضف فئة") || lower.contains("اضف فئة")
                || lower.contains("أنشئ عضوية") || lower.contains("انشئ عضوية")
                || lower.contains("سوي عضوية") || lower.contains("فئة عضوية جديدة")
                || lower.contains("create tier") || lower.contains("draft tier")
                || lower.contains("create a tier") || lower.contains("make a tier")
                || lower.contains("new tier") || lower.contains("createdrafttier")
                || lower.contains("make a new membership") || lower.contains("make a membership")
                || lower.contains("create a new membership") || lower.contains("create membership");
    }

    private static boolean isInsightsQuery(String text) {
        if (text == null) return false;
        String lower = text.toLowerCase(Locale.ROOT);
        return lower.contains("مؤشر") || lower.contains("رؤى") || lower.contains("تقرير")
                || lower.contains("ملخص") || lower.contains("تحويل") || lower.contains("إيراد")
                || lower.contains("kpi") || lower.contains("insight") || lower.contains("revenue")
                || lower.contains("executive summary") || lower.contains("bank");
    }

    private static void requireStaff() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        boolean staff = auth != null && auth.getAuthorities().stream()
                .anyMatch(a -> "ROLE_STAFF".equals(a.getAuthority()));
        if (!staff) throw new AccessDeniedException("Staff only");
    }
}
