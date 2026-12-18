package sa.cx.athar.ai.skill;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.PrivacyFilter;
import sa.cx.athar.ai.intent.IntentClassifier;
import sa.cx.athar.model.Activity;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.PartnerOffer;
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.PartnerOfferRepository;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Answers factual queries about live published tiers, upcoming activities, and active partner offers
 * directly from the database (halalas divided by 100, discount codes masked for guests).
 */
@Component
@ConditionalOnAiEnabled
public class LiveCatalogResponder {

    private static final ZoneId RIYADH = ZoneId.of("Asia/Riyadh");
    private static final DateTimeFormatter DATE_FMT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm").withZone(RIYADH);

    private static final List<String> EXPLICIT_TIER_KEYWORDS = List.of(
            "فئات العضوية", "فئة العضوية", "الباقات", "باقات العضوية",
            "رسوم العضوية", "تكلفة العضوية", "أسعار العضوية", "اسعار العضوية", "سعر العضوية",
            "membership fee", "membership fees", "membership cost", "membership pricing",
            "membership tiers", "tier price", "tiers");
    private static final List<String> GENERIC_FEE_KEYWORDS = List.of(
            "رسوم", "تكلفة", "أسعار", "اسعار", "سعر", "fee", "fees", "cost", "price", "pricing");
    private static final List<String> MEMBERSHIP_CONTEXT_KEYWORDS = List.of(
            "عضوية", "عضويات", "منتسب", "سفير", "فئة", "فئات", "باقة", "باقات", "اشتراك",
            "membership", "affiliate", "ambassador", "tier", "package", "subscription");
    private static final List<String> POLICY_OR_FUTURE_EXCLUSIONS = List.of(
            "مستقبل", "مستقبلاً", "مستقبلا", "ستزيد", "زيادة", "تزيد", "استرداد", "استرجاع",
            "شروط", "لائحة", "نظام", "مادة", "تجميد", "إلغاء", "الغاء",
            "refund", "increase", "future", "bylaw", "policy", "eligibility", "condition", "cancel",
            "ما ضبط", "ما اشتغل", "ما قدرت", "مشكلة", "فشل", "خطأ", "خطا",
            "حاولت اسدد", "حاولت أسدد", "لم يتم", "لم تتفعل", "لا يعمل", "تعذر",
            "failed", "error", "issue", "problem", "didn't work", "couldn't", "can't pay");

    private static final List<String> ACTIVITY_KEYWORDS = List.of(
            "الفعاليات القادمة", "الفعاليات الجاية", "فعاليات قادمة", "فعاليات الجمعية",
            "الأنشطة القادمة", "ورش العمل", "upcoming events", "upcoming activities", "upcoming workshops");
    private static final Pattern ACTIVITY_FEE_PATTERN = Pattern.compile(
            "(?i)(?:(?:رسوم|تكلفة|أسعار|اسعار|سعر)\\s+(?:ال)?(?:ورشة|ورش|فعالية|فعاليات|نشاط|أنشطة|انشطة)"
                    + "|(?:ورشة|ورش|فعالية|فعاليات|نشاط|أنشطة|انشطة)\\s+(?:العمل\\s+)?(?:القادمة\\s+)?(?:رسوم|تكلفة|أسعار|اسعار|سعر)"
                    + "|\\b(?:fee|fees|cost|costs|price|prices|pricing)\\s+(?:of|for)\\s+(?:the\\s+)?(?:upcoming\\s+)?(?:workshop|workshops|event|events|activity|activities)\\b"
                    + "|\\b(?:workshop|workshops|event|events|activity|activities)\\s+(?:fee|fees|cost|costs|price|prices|pricing)\\b)");
    private static final Pattern TIER_PRICE_PATTERN = Pattern.compile(
            "(?iu)(?:(?:رسوم|تكلفة|أسعار|اسعار|سعر)\\s+(?:ال)?(?:عضوية|عضويات|فئة|فئات|باقة|باقات|اشتراك|منتسب|سفير)"
                    + "|(?:ال)?(?:عضوية|عضويات|فئة|فئات|باقة|باقات|اشتراك|منتسب|سفير)\\s+(?:رسوم|تكلفة|أسعار|اسعار|سعر)"
                    + "|\\b(?:fee|fees|cost|costs|price|prices|pricing)\\s+(?:of|for)\\s+(?:the\\s+)?(?:membership|affiliate|ambassador|tier|tiers|package|packages|subscription)(?:\\s+(?:tier|tiers|plan|package|membership))?\\b"
                    + "|\\b(?:membership|affiliate|ambassador|tier|tiers|package|packages|subscription)\\s+(?:tiers?\\s+)?(?:fee|fees|cost|costs|price|prices|pricing)\\b)");
    private static final Pattern INCLUDED_CLAUSE_PREFIX = Pattern.compile(
            "(?iu)(?<![\\p{L}\\p{N}_])(?:شامل[ةه]?\\u064b?|تشمل|يشمل|متضمن[ةه]?\\u064b?|بما\\s+في(?:ها|ه)?|مع|(?:including|includes|with)(?:\\s+the)?)\\s*$");
    private static final Pattern COMPARISON_PREFIX = Pattern.compile(
            "(?iu)(?:\\b(?:compare|compared|comparing|comparison|contrast|contrasted)\\s+with(?:\\s+the)?|(?:ب?المقارن[ةه]|مقارن[ةه]\\u064b?)\\s+مع)\\s*$");
    private static final Pattern COORDINATED_FEE_BRIDGE = Pattern.compile(
            "(?iu)^(?:\\s+(?:العمل|القادمة|الجاية|الحالية))*"
                    + "\\s*(?:[،,]\\s*(?:(?:و|أو|او)\\s*|(?:and|or|plus)\\s+)?|(?:و\\s*|أو\\s+|او\\s+|&\\s*)|\\b(?:and|or|plus)\\s+)"
                    + "(?:the\\s+)?(?:upcoming\\s+)?$");

    private static final List<String> OFFER_KEYWORDS = List.of(
            "عروض الشركاء", "عروض الأعضاء", "العروض المتاحة", "خصومات", "كود خصم", "أكواد خصم",
            "partner offers", "member offers", "discounts", "discount code");

    private final MembershipTierRepository tiers;
    private final ActivityRepository activities;
    private final PartnerOfferRepository offers;

    public LiveCatalogResponder() {
        this(null, null, null);
    }

    @Autowired
    public LiveCatalogResponder(@Autowired(required = false) MembershipTierRepository tiers,
                                @Autowired(required = false) ActivityRepository activities,
                                @Autowired(required = false) PartnerOfferRepository offers) {
        this.tiers = tiers;
        this.activities = activities;
        this.offers = offers;
    }

    public Optional<ChatResponseDTO> tryAnswer(IntentClassificationDTO c, Authentication auth, boolean isArabic) {
        String text = c.redactedText();
        if (text == null || text.isBlank()) {
            return Optional.empty();
        }
        String lower = PrivacyFilter.stripArabicDiacritics(text).toLowerCase(Locale.ROOT);

        if (tiers != null && isTierPricingQuery(lower)
                && !containsAny(lower, POLICY_OR_FUTURE_EXCLUSIONS)
                && !IntentClassifier.isStaffMutation(lower)) {
            return answerLiveTiers(c, isArabic);
        }
        if (activities != null && containsAny(lower, ACTIVITY_KEYWORDS)) {
            return answerUpcomingActivities(c, auth, isArabic);
        }
        if (offers != null && containsAny(lower, OFFER_KEYWORDS)) {
            return answerPartnerOffers(c, auth, isArabic);
        }
        return Optional.empty();
    }

    private Optional<ChatResponseDTO> answerLiveTiers(IntentClassificationDTO c, boolean isArabic) {
        List<MembershipTier> live = tiers.findByStatusAndVisibilityOrderByAnnualFeeHalalas(
                MembershipTier.Status.PUBLISHED, MembershipTier.Visibility.PUBLIC);
        if (live.isEmpty()) {
            return Optional.empty();
        }
        StringBuilder sb = new StringBuilder();
        sb.append(isArabic ? "فئات العضوية المتاحة حالياً ورسومها:" : "Currently published membership tiers and fees:");
        for (MembershipTier t : live) {
            String feeText = t.getAnnualFeeHalalas() == 0
                    ? (isArabic ? "مجانية" : "Free")
                    : formatSar(t.getAnnualFeeHalalas()) + (isArabic ? " ر.س" : " SAR");
            int months = t.getDurationMonths() > 0 ? t.getDurationMonths() : 12;
            String aud = t.getAudience() == Member.AccountType.COMPANY
                    ? (isArabic ? "شركات" : "Companies")
                    : (isArabic ? "أفراد" : "Individuals");
            String name = isArabic ? t.getNameAr() : t.getNameEn();
            sb.append("\n• ").append(name).append(" (").append(aud).append("): ")
                    .append(feeText).append(isArabic ? " / " + months + " شهراً" : " / " + months + " months");
        }
        String prompt = isArabic
                ? "\n\nهل ترغب في الانتقال إلى «مقارنة فئات العضوية والمزايا» الآن؟"
                : "\n\nWould you like to go to \"Tier Comparison\" now?";
        return Optional.of(new ChatResponseDTO(
                sb.append(prompt).toString(),
                List.of("/tiers"),
                c.intent().name(),
                c.department().name(),
                null,
                false,
                "/tiers",
                isArabic ? "مقارنة فئات العضوية والمزايا" : "Tier Comparison",
                false,
                false,
                "SUPPORT_AGENT"
        ));
    }

    private Optional<ChatResponseDTO> answerUpcomingActivities(IntentClassificationDTO c, Authentication auth, boolean isArabic) {
        Instant now = Instant.now();
        List<Activity> upcoming = activities.findAllByOrderByStartsAtDesc().stream()
                .filter(a -> a.getStartsAt() != null && a.getStartsAt().isAfter(now))
                .sorted(Comparator.comparing(Activity::getStartsAt))
                .limit(5)
                .toList();
        if (upcoming.isEmpty()) {
            String msg = isArabic
                    ? "لا توجد فعاليات مجدولة حالياً. يمكنك متابعة الجديد عبر منصة أثر أو سؤال فريق الدعم."
                    : "There are currently no upcoming scheduled activities.";
            return Optional.of(new ChatResponseDTO(msg, List.of(), c.intent().name(), c.department().name(),
                    null, false, null, null, false, false, "SUPPORT_AGENT"));
        }
        StringBuilder sb = new StringBuilder();
        sb.append(isArabic ? "الفعاليات والأنشطة القادمة:" : "Upcoming activities & events:");
        for (Activity a : upcoming) {
            String costText = a.getBasePriceHalalas() <= 0
                    ? (isArabic ? "مجانية" : "Free")
                    : formatSar(a.getBasePriceHalalas()) + (isArabic ? " ر.س" : " SAR");
            sb.append("\n• ").append(a.getTitleAr())
                    .append(" - ").append(DATE_FMT.format(a.getStartsAt()))
                    .append(" - ").append(costText)
                    .append(isArabic ? " (" + a.getPoints() + " نقطة)" : " (" + a.getPoints() + " pts)");
        }
        String redirectPath = null;
        String redirectLabel = null;
        if (hasRole(auth, "ROLE_STAFF")) {
            redirectPath = "/admin/activities";
            redirectLabel = isArabic ? "إدارة الفعاليات" : "Activity Management";
        } else if (hasRole(auth, "ROLE_MEMBER")) {
            redirectPath = "/checkin";
            redirectLabel = isArabic ? "تسجيل الحضور للفعاليات" : "Event Check-in";
        }
        if (redirectPath != null) {
            sb.append(isArabic
                    ? "\n\nهل ترغب في الانتقال إلى «" + redirectLabel + "» الآن؟"
                    : "\n\nWould you like to go to \"" + redirectLabel + "\" now?");
        }
        return Optional.of(new ChatResponseDTO(
                sb.toString(),
                redirectPath != null ? List.of(redirectPath) : List.of(),
                c.intent().name(),
                c.department().name(),
                null,
                false,
                redirectPath,
                redirectLabel,
                false,
                false,
                "SUPPORT_AGENT"
        ));
    }

    private Optional<ChatResponseDTO> answerPartnerOffers(IntentClassificationDTO c, Authentication auth, boolean isArabic) {
        LocalDate today = LocalDate.now(RIYADH);
        List<PartnerOffer> active = offers.findByActiveTrueOrderByCreatedAtDesc().stream()
                .filter(o -> o.getExpiresAt() == null || !o.getExpiresAt().isBefore(today))
                .limit(5)
                .toList();
        if (active.isEmpty()) {
            String msg = isArabic
                    ? "لا توجد عروض شركاء نشطة حالياً."
                    : "There are currently no active partner offers.";
            return Optional.of(new ChatResponseDTO(msg, List.of(), c.intent().name(), c.department().name(),
                    null, false, null, null, false, false, "SUPPORT_AGENT"));
        }
        boolean signedIn = isAuthenticated(auth);
        StringBuilder sb = new StringBuilder();
        sb.append(isArabic ? "عروض الشركاء المتاحة حالياً:" : "Currently active partner offers:");
        for (PartnerOffer o : active) {
            sb.append("\n• ").append(o.getPartnerNameAr()).append(" - ").append(o.getTitleAr());
            if (signedIn && o.getDiscountCode() != null && !o.getDiscountCode().isBlank()) {
                sb.append(isArabic ? " (كود الخصم: " + o.getDiscountCode() + ")" : " (Code: " + o.getDiscountCode() + ")");
            }
        }
        String redirectPath;
        String redirectLabel;
        if (signedIn) {
            redirectPath = "/member";
            redirectLabel = isArabic ? "لوحة تحكم العضو" : "Member Dashboard";
            sb.append(isArabic
                    ? "\n\nهل ترغب في الانتقال إلى «" + redirectLabel + "» الآن؟"
                    : "\n\nWould you like to go to \"" + redirectLabel + "\" now?");
        } else {
            redirectPath = "/login";
            redirectLabel = isArabic ? "تسجيل الدخول" : "Login";
            sb.append(isArabic
                    ? "\n\nسجّل دخولك لعرض أكواد الخصم. هل ترغب في الانتقال إلى «تسجيل الدخول» الآن؟"
                    : "\n\nSign in to view discount codes. Would you like to go to \"Login\" now?");
        }
        return Optional.of(new ChatResponseDTO(
                sb.toString(),
                List.of(redirectPath),
                c.intent().name(),
                c.department().name(),
                null,
                false,
                redirectPath,
                redirectLabel,
                false,
                false,
                "SUPPORT_AGENT"
        ));
    }

    private static boolean isTierPricingQuery(String lower) {
        Matcher activityFee = ACTIVITY_FEE_PATTERN.matcher(lower);
        if (activityFee.find()) {
            Matcher tierPrice = TIER_PRICE_PATTERN.matcher(lower);
            if (!tierPrice.find()) {
                return false;
            }
            int prevIncludedEnd = -1;
            do {
                boolean startsInclusion = isIncludedClausePrefix(lower.substring(0, activityFee.start()));
                boolean continuesInclusion = prevIncludedEnd >= 0
                        && COORDINATED_FEE_BRIDGE.matcher(lower.substring(prevIncludedEnd, activityFee.start())).matches();
                if (!startsInclusion && !continuesInclusion) {
                    return false;
                }
                prevIncludedEnd = activityFee.end();
            } while (activityFee.find());
            return true;
        }
        return containsAny(lower, EXPLICIT_TIER_KEYWORDS)
                || (containsAny(lower, GENERIC_FEE_KEYWORDS) && containsAny(lower, MEMBERSHIP_CONTEXT_KEYWORDS));
    }

    private static boolean isIncludedClausePrefix(String prefix) {
        return INCLUDED_CLAUSE_PREFIX.matcher(prefix).find() && !COMPARISON_PREFIX.matcher(prefix).find();
    }

    private static String formatSar(int halalas) {
        return BigDecimal.valueOf(halalas, 2).stripTrailingZeros().toPlainString();
    }

    private static boolean isAuthenticated(Authentication auth) {
        return auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken);
    }

    private static boolean hasRole(Authentication auth, String role) {
        return isAuthenticated(auth) && auth.getAuthorities().stream().anyMatch(a -> role.equals(a.getAuthority()));
    }

    private static boolean containsAny(String text, List<String> needles) {
        return needles.stream().anyMatch(text::contains);
    }
}
