package sa.cx.athar.ai.skill;

import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.guardrails.PrivacyFilter;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Registry of deterministic platform workflows for Athar (Onboarding, Renewal, Attendance, LinkedIn Studio).
 * Provides pre-authored bilingual guidance for 'after', 'before', and 'how' questions.
 */
@Component
@ConditionalOnAiEnabled
public class WorkflowRegistry {

    public record WorkflowStep(
            String concept,
            String targetPageKey,
            String targetPath,
            String guidanceAr,
            String guidanceEn
    ) {}

    public record ConceptWorkflow(
            String concept,
            WorkflowStep nextStep,
            WorkflowStep prevStep,
            WorkflowStep howStep
    ) {}

    public static final String CONCEPT_ONBOARDING = "onboarding";
    public static final String CONCEPT_RENEWAL = "renewal";
    public static final String CONCEPT_ATTENDANCE = "attendance";
    public static final String CONCEPT_STUDIO = "studio";

    private record ConceptRule(String concept, List<String> keywords, List<String> exclusions) {
        ConceptRule(String concept, List<String> keywords) {
            this(concept, keywords, List.of());
        }

        boolean matches(String lower) {
            for (String ex : exclusions) {
                if (lower.contains(ex)) {
                    return false;
                }
            }
            for (String kw : keywords) {
                if (lower.contains(kw)) {
                    return true;
                }
            }
            return false;
        }
    }

    private static final List<ConceptRule> CONCEPT_RULES = List.of(
            new ConceptRule(CONCEPT_RENEWAL, List.of("تجديد", "ترقية", "تحديث اشتراك", "تجديد اشتراك", "renew", "renewal", "upgrade")),
            new ConceptRule(CONCEPT_ATTENDANCE, List.of("حضور", "فعالية", "فعاليات", "نشاط", "checkin", "check-in", "attendance", "activity")),
            new ConceptRule(CONCEPT_STUDIO, List.of("لينكد", "linkedin", "استوديو", "studio", "شهادة انتساب", "كرت لينكد", "بطاقة لينكد", "badge")),
            new ConceptRule(CONCEPT_ONBOARDING,
                    List.of("تسجيل", "انضمام", "اشتراك", "عضوية جديدة", "انتساب", "register", "join", "onboarding"),
                    List.of("تسجيل دخول", "تسجيل الدخول", "login", "signin", "sign in"))
    );

    private final Map<String, ConceptWorkflow> workflows;

    public WorkflowRegistry() {
        this.workflows = Map.of(
                CONCEPT_ONBOARDING, new ConceptWorkflow(
                        CONCEPT_ONBOARDING,
                        new WorkflowStep(CONCEPT_ONBOARDING, "nav.member", "/member",
                                "للأفراد (منتسب وسفير): تتفعّل العضوية فور السداد الإلكتروني وتصدر بطاقتك مباشرة. أما الشركات فتمر بمراجعة الجمعية أولاً، وبعد القبول يُتاح السداد الإلكتروني أو التحويل البنكي في **لوحة تحكم العضو**.",
                                "For individuals (Affiliate & Ambassador): membership activates immediately after online payment. Companies are reviewed by staff first, after which electronic or bank transfer payment opens in the **Member Dashboard**."),
                        new WorkflowStep(CONCEPT_ONBOARDING, "nav.tiers", "/tiers",
                                "قبل تقديم طلب الانتساب، يُنصح بالاطلاع على **مقارنة فئات العضوية والمزايا** لاختيار الفئة المناسبة.",
                                "Before applying, review the **Tier Comparison & Benefits** to choose the right membership category."),
                        new WorkflowStep(CONCEPT_ONBOARDING, "nav.register", "/register",
                                "للانضمام إلى الجمعية، قم بتعبئة بياناتك عبر **نموذج الانتساب والتسجيل** (مع رابط LinkedIn لفئة السفير)، ويسدد الأفراد فورياً بينما تراجع الجمعية طلبات المنشآت أولاً.",
                                "To join the association, fill in your information via the **Registration Wizard** (with LinkedIn URL for Ambassador); individuals pay for instant activation while company applications are reviewed first.")
                ),
                CONCEPT_RENEWAL, new ConceptWorkflow(
                        CONCEPT_RENEWAL,
                        new WorkflowStep(CONCEPT_RENEWAL, "nav.member", "/member",
                                "بعد سداد رسوم التجديد أو فرق الترقية، يتم تحديث تاريخ الصلاحية أو الفئة فوراً وتفعيل المزايا في بطاقتك الرقمية.",
                                "After paying renewal fees or the upgrade difference, your expiration date or tier is immediately updated on your digital card."),
                        new WorkflowStep(CONCEPT_RENEWAL, "nav.tiers", "/tiers",
                                "قبل تجديد العضوية أو ترقيتها من منتسب إلى سفير، راجع الرسوم والمزايا المحدثة في **صفحة فئات العضوية**.",
                                "Before renewing or upgrading from Affiliate to Ambassador, review updated fees and perks on the **Tiers Comparison** page."),
                        new WorkflowStep(CONCEPT_RENEWAL, "nav.member", "/member",
                                "يمكنك تجديد عضويتك بسداد رسوم التجديد، أو الترقية ذاتياً من منتسب إلى سفير بسداد فرق الرسوم مباشرة من **لوحة تحكم العضو**.",
                                "You can renew your membership by paying the renewal fees, or self-upgrade from Affiliate to Ambassador by paying the fee difference directly in your **Member Dashboard**.")
                ),
                CONCEPT_ATTENDANCE, new ConceptWorkflow(
                        CONCEPT_ATTENDANCE,
                        new WorkflowStep(CONCEPT_ATTENDANCE, "nav.member", "/member",
                                "بعد تأكيد تسجيل الحضور في الفعالية، تُحتسب نقاط التفاعل وتظهر في ملفك الشخصي ولوحة الإنجازات.",
                                "After check-in confirmation, engagement points are awarded to your member profile."),
                        new WorkflowStep(CONCEPT_ATTENDANCE, "nav.admin_activities", "/admin/activities",
                                "قبل الحضور، تأكد من التسجيل المسبق في الفعالية والحصول على الرمز الشريطي للبطاقة.",
                                "Before attending, ensure you are registered for the event and have your digital card ready."),
                        new WorkflowStep(CONCEPT_ATTENDANCE, "nav.checkin", "/checkin",
                                "يتم تسجيل الحضور بمسح رمز QR أو إدخال رقم العضوية (ATH-########) لدى منظمي الفعالية، وتُحتسب نقاط التفاعل وتظهر في ملفك الشخصي بعد تأكيد الحضور.",
                                "Check-in is recorded by scanning the QR code or providing your membership number at the gate, and engagement points are credited to your profile once attendance is confirmed.")
                ),
                CONCEPT_STUDIO, new ConceptWorkflow(
                        CONCEPT_STUDIO,
                        new WorkflowStep(CONCEPT_STUDIO, "external.linkedin", "https://linkedin.com",
                                "بعد تصدير بطاقة الانتساب كصورة، شاركها على شبكة LinkedIn وأرفق رابط التحقق الرسمي.",
                                "After downloading your badge image, share it on LinkedIn alongside your official verification URL."),
                        new WorkflowStep(CONCEPT_STUDIO, "nav.member", "/member",
                                "قبل تصميم بطاقة LinkedIn، تأكد من صلاحية وتفعيل عضويتك في الجمعية عبر لوحة العضو.",
                                "Before designing your LinkedIn card, verify your active membership status in the Member Dashboard."),
                        new WorkflowStep(CONCEPT_STUDIO, "nav.studio", "/studio",
                                "يمكنك تصميم بطاقة عضويتك وتصديرها بصيغة PNG من خلال **استوديو بطاقة لينكد إن**.",
                                "You can customize and export your membership badge as a PNG in the **LinkedIn Card Studio**.")
                )
        );
    }

    public Optional<ConceptWorkflow> findWorkflow(String concept) {
        if (concept == null) return Optional.empty();
        return Optional.ofNullable(workflows.get(concept.toLowerCase(Locale.ROOT)));
    }

    public Optional<ConceptWorkflow> findMatchByQuery(String query) {
        if (query == null || query.isBlank()) return Optional.empty();
        String q = PrivacyFilter.stripArabicDiacritics(query).toLowerCase(Locale.ROOT);
        for (ConceptRule rule : CONCEPT_RULES) {
            if (rule.matches(q)) {
                return Optional.ofNullable(workflows.get(rule.concept()));
            }
        }
        return Optional.empty();
    }

    public Optional<WorkflowStep> findWorkflowStep(String concept, String direction) {
        return findWorkflow(concept).map(wf -> switch (direction != null ? direction.toLowerCase(Locale.ROOT) : "") {
            case "next", "after", "بعد" -> wf.nextStep();
            case "prev", "before", "قبل" -> wf.prevStep();
            default -> wf.howStep();
        });
    }

    public Map<String, ConceptWorkflow> getAllWorkflows() {
        return Map.copyOf(workflows);
    }
}
