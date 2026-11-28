package sa.cx.athar.ai.skill;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.intent.IntentClassifier;
import sa.cx.athar.ai.tools.MemberVerificationTool;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.Payment;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.PaymentRepository;
import sa.cx.athar.repository.SupportTicketRepository;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;

/**
 * Membership Agent (وكيل العضوية):
 * - Deterministic Zero-PII verification by ATH-######## certificate number.
 * - Authenticated member self-service: live status, renewal reminders, Ambassador welcome-post schedule,
 *   bank transfer status, Affiliate -> Ambassador upgrade fee quote, and personal support ticket status.
 */
@Component
@ConditionalOnAiEnabled
public class MemberVerificationSkill implements Skill {

    public static final String AGENT_ROLE = "MEMBERSHIP_AGENT";

    private final MemberVerificationTool verification;
    private final MemberRepository members;
    private final MembershipTierRepository tiers;
    private final PaymentRepository payments;
    private final SupportTicketRepository tickets;

    public MemberVerificationSkill(MemberVerificationTool verification) {
        this(verification, null, null, null, null);
    }

    public MemberVerificationSkill(MemberVerificationTool verification,
                                   MemberRepository members,
                                   MembershipTierRepository tiers,
                                   PaymentRepository payments) {
        this(verification, members, tiers, payments, null);
    }

    @Autowired
    public MemberVerificationSkill(MemberVerificationTool verification,
                                   @Autowired(required = false) MemberRepository members,
                                   @Autowired(required = false) MembershipTierRepository tiers,
                                   @Autowired(required = false) PaymentRepository payments,
                                   @Autowired(required = false) SupportTicketRepository tickets) {
        this.verification = verification;
        this.members = members;
        this.tiers = tiers;
        this.payments = payments;
        this.tickets = tickets;
    }

    @Override
    public String getName() {
        return "MEMBER_VERIFICATION";
    }

    @Override
    public String getDescription() {
        return "Membership Agent: certificate verification, status, upgrade quote, and welcome-post schedule";
    }

    @Override
    public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
        boolean isArabic = SkillDispatcher.isArabicText(c.redactedText());
        Matcher m = IntentClassifier.MEMBERSHIP_NUMBER.matcher(c.redactedText());
        if (m.find()) {
            MemberVerificationTool.Verification v = verification.verifyMembership(m.group());
            String text = v.found()
                    ? "العضوية %s: الفئة %s، الحالة %s، سارية حتى %s.".formatted(
                            v.membershipNumber(),
                            v.tierNameAr(),
                            v.status(),
                            v.validUntil() == null ? "—" : v.validUntil())
                    : "لا توجد عضوية بالرقم %s.".formatted(v.membershipNumber());
            return new ChatResponseDTO(text, List.of(), c.intent().name(), c.department().name(),
                    null, false, null, null, false, false, AGENT_ROLE);
        }

        if (auth != null && auth.isAuthenticated() && members != null) {
            Optional<Member> found = members.findByEmailIgnoreCase(auth.getName());
            if (found.isPresent()) {
                return buildMemberInsight(found.get(), c, isArabic);
            }
        }

        String msg = isArabic
                ? "يرجى إرسال رقم العضوية بالصيغة ATH-######## للتحقق من الشهادة، أو تسجيل الدخول للاستعلام عن حالة عضويتك أو الترقية أو موعد الترحيب."
                : "Please provide a membership number (ATH-########) to verify a certificate, or sign in to view your membership status, upgrade options, or welcome post schedule.";
        String redirectPath = (auth == null || !auth.isAuthenticated()) ? "/login" : null;
        String redirectLabel = redirectPath != null ? (isArabic ? "تسجيل الدخول" : "Login") : null;
        return new ChatResponseDTO(msg, List.of(), c.intent().name(), c.department().name(),
                null, false, redirectPath, redirectLabel, false, false, AGENT_ROLE);
    }

    private ChatResponseDTO buildMemberInsight(Member m, IntentClassificationDTO c, boolean isArabic) {
        String lower = c.redactedText().toLowerCase(Locale.ROOT);
        if (tickets != null && isTicketStatusQuery(lower)) {
            return buildMemberTicketsSummary(m, c, isArabic);
        }
        StringBuilder sb = new StringBuilder();
        sb.append(isArabic
                ? "حالة عضويتك (%s — فئة %s): %s.".formatted(m.getMembershipNumber(), m.getTier().getNameAr(), statusAr(m.getStatus()))
                : "Your membership (%s — %s): %s.".formatted(m.getMembershipNumber(), m.getTier().getNameEn(), m.getStatus().name()));

        if (m.getExpiresAt() != null) {
            Instant now = Instant.now();
            if (m.getExpiresAt().isBefore(now)) {
                long daysExpired = ChronoUnit.DAYS.between(m.getExpiresAt(), now);
                sb.append(isArabic ? " انتهت الصلاحية منذ %d يوماً — يمكنك التجديد فوراً من لوحة العضو.".formatted(daysExpired)
                        : " Expired %d days ago — renew in Member Dashboard.".formatted(daysExpired));
            } else {
                long daysLeft = ChronoUnit.DAYS.between(now, m.getExpiresAt());
                if (daysLeft <= 30) {
                    sb.append(isArabic ? " تذكير بالتجديد: متبقي %d يوماً على انتهاء العضوية.".formatted(daysLeft)
                            : " Renewal reminder: %d days remaining.".formatted(daysLeft));
                }
            }
        }

        if (m.getWelcomePostStatus() == Member.WelcomePostStatus.SCHEDULED) {
            String sched = m.getWelcomePostScheduledFor() != null
                    ? m.getWelcomePostScheduledFor().toString()
                    : (isArabic ? "الجدول الأسبوعي القادم" : "the upcoming weekly schedule");
            sb.append(isArabic
                    ? "\n• ترحيب السفير: مجدول للنشر بتاريخ %s على قنوات الجمعية.".formatted(sched)
                    : "\n• Ambassador welcome post: scheduled for %s.".formatted(sched));
        } else if (m.getWelcomePostStatus() == Member.WelcomePostStatus.PUBLISHED) {
            sb.append(isArabic ? "\n• ترحيب السفير: تم النشر عبر منصات الجمعية." : "\n• Ambassador welcome post: published.");
        }

        if (payments != null) {
            payments.findFirstByMemberIdAndPaymentMethodAndStatusOrderByCreatedAtDesc(
                    m.getId(), Payment.PaymentMethod.BANK_TRANSFER, Payment.Status.INITIATED)
                    .ifPresent(p -> sb.append(isArabic
                            ? "\n• التحويل البنكي المرجعي (%s) قيد المراجعة والتحقق من الفريق المالي.".formatted(p.getBankTransferReference())
                            : "\n• Bank transfer (%s) is pending financial verification.".formatted(p.getBankTransferReference())));
        }

        if ((lower.contains("ترق") || lower.contains("أرقي") || lower.contains("ارقي") || lower.contains("سفير")
                || lower.contains("upgrade") || lower.contains("فرق"))
                && "AFFILIATE".equalsIgnoreCase(m.getTier().getCode())
                && m.getStatus() == Member.Status.ACTIVE
                && tiers != null) {
            tiers.findByCode("AMBASSADOR").ifPresent(amb -> {
                int diffSar = Math.max(0, (amb.getAnnualFeeHalalas() - m.getTier().getAnnualFeeHalalas()) / 100);
                sb.append(isArabic
                        ? "\n• الترقية الذاتية إلى سفير: فرق الرسوم %d ريال سعودي (يتطلب رابط LinkedIn) ويمكنك تنفيذها مباشرة من لوحة العضو.".formatted(diffSar)
                        : "\n• Self-service upgrade to Ambassador: %d SAR difference (LinkedIn URL required) in Member Dashboard.".formatted(diffSar));
            });
        }

        return new ChatResponseDTO(
                sb.toString(),
                List.of("/member"),
                c.intent().name(),
                c.department().name(),
                null,
                false,
                "/member",
                isArabic ? "لوحة العضو" : "Member Dashboard",
                false,
                false,
                AGENT_ROLE
        );
    }

    private ChatResponseDTO buildMemberTicketsSummary(Member m, IntentClassificationDTO c, boolean isArabic) {
        List<SupportTicket> list = tickets.findByMemberIdOrderByCreatedAtDesc(m.getId());
        if (list.isEmpty()) {
            String msg = isArabic
                    ? "لا توجد لديك تذاكر دعم حالياً. يمكنك فتح تذكرة جديدة من صفحة التذاكر أو عبر إخباري بالمشكلة."
                    : "You currently have no support tickets. You can open one from your tickets page or tell me your issue.";
            return new ChatResponseDTO(msg, List.of("/member/tickets"), c.intent().name(), c.department().name(),
                    null, false, "/member/tickets", isArabic ? "تذاكر الدعم الخاصة بي" : "My Support Tickets",
                    false, false, AGENT_ROLE);
        }
        long openCount = list.stream().filter(t -> t.getStatus() != SupportTicket.Status.CLOSED).count();
        long closedCount = list.size() - openCount;
        StringBuilder sb = new StringBuilder();
        sb.append(isArabic
                ? "ملخص تذاكرك (%d نشطة · %d مغلقة):".formatted(openCount, closedCount)
                : "Your support tickets (%d active · %d closed):".formatted(openCount, closedCount));
        list.stream().limit(3).forEach(t -> {
            String shortId = t.getId() != null ? t.getId().toString().substring(0, 8) : "—";
            String status = isArabic ? ticketStatusAr(t.getStatus()) : t.getStatus().name();
            String title = t.getSummaryAr() != null ? t.getSummaryAr() : t.getQuestionRedacted();
            sb.append("\n• #").append(shortId).append(" (").append(status).append("): ").append(title);
        });
        return new ChatResponseDTO(
                sb.toString(),
                List.of("/member/tickets"),
                c.intent().name(),
                c.department().name(),
                null,
                false,
                "/member/tickets",
                isArabic ? "تذاكر الدعم الخاصة بي" : "My Support Tickets",
                false,
                false,
                AGENT_ROLE
        );
    }

    private static boolean isTicketStatusQuery(String lower) {
        return lower.contains("تذكرتي") || lower.contains("تذاكري") || lower.contains("تذاكر")
                || lower.contains("my ticket") || lower.contains("my tickets") || lower.contains("ticket status");
    }

    private static String ticketStatusAr(SupportTicket.Status s) {
        if (s == null) return "مفتوحة";
        return switch (s) {
            case OPEN -> "مفتوحة";
            case IN_PROGRESS -> "قيد المعالجة";
            case WAITING_FOR_MEMBER -> "بانتظار ردك";
            case CLOSED -> "مغلقة";
        };
    }

    private static String statusAr(Member.Status s) {
        return switch (s) {
            case PENDING_REVIEW -> "قيد المراجعة";
            case PENDING_PAYMENT -> "بانتظار السداد";
            case ACTIVE -> "نشطة";
            case GRACE_PERIOD -> "فترة سماح";
            case EXPIRED -> "منتهية";
            case SUSPENDED -> "موقوفة";
            case REJECTED -> "مرفوضة";
        };
    }
}
