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
import sa.cx.athar.ai.skill.annotation.RequiresRole;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.PaymentRepository;
import sa.cx.athar.service.KpiService;
import sa.cx.athar.service.MembershipService;

import java.util.List;
import java.util.Locale;
import java.util.UUID;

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

    public record DraftResult(UUID tierId, String code, String status, String visibility, String editUrl) {}

    private final MembershipService membership;
    private final ChatClient chatClient;
    private final ModelClientProperties props;
    private final KpiService kpis;
    private final PaymentRepository payments;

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
        if (!isDraftTierCommand(c.redactedText()) && isInsightsQuery(c.redactedText()) && kpis != null) {
            return new ChatResponseDTO(
                    buildExecutiveInsightsText(),
                    List.of("/admin"),
                    c.intent().name(),
                    c.department().name(),
                    null,
                    false,
                    "/admin",
                    "لوحة العمليات والمؤشرات",
                    false,
                    false,
                    AGENT_ROLE
            );
        }
        if (props == null || props.mockMode() || chatClient == null) {
            return new ChatResponseDTO("المساعد في الوضع التجريبي؛ إنشاء مسودات الفئات بالأوامر النصية يتطلب OPENAI_API_KEY (بينما يمكنك طلب ملخص المؤشرات مباشرة أو استخدام لوحة الإدارة).",
                    List.of(), c.intent().name(), c.department().name(), null,
                    false, "/admin/tiers", "فئات العضوية", false, false, AGENT_ROLE);
        }
        try {
            String text = chatClient.prompt()
                    .system(staffPrompt)
                    .user(c.redactedText())
                    .tools(this)
                    .call()
                    .content();
            return new ChatResponseDTO(text, List.of(), c.intent().name(), c.department().name(),
                    null, false, null, null, false, false, AGENT_ROLE);
        } catch (RuntimeException e) {
            log.warn("Staff command failed", e);
            return new ChatResponseDTO("تعذر تنفيذ الأمر. حاول مرة أخرى أو استخدم لوحة الإدارة.",
                    List.of(), c.intent().name(), c.department().name(), null,
                    false, null, null, false, false, AGENT_ROLE);
        }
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
                || lower.contains("create tier") || lower.contains("draft tier")
                || lower.contains("createdrafttier");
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
