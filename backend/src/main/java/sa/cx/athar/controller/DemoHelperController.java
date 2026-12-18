package sa.cx.athar.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextHolderStrategy;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import sa.cx.athar.model.*;
import sa.cx.athar.repository.*;
import sa.cx.athar.service.CheckInCodeService;
import sa.cx.athar.service.KpiService;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * MVP Demo & Tester Helper endpoints (always enabled for MVP testing).
 */
@RestController
@RequestMapping("/api/public/demo")
@RequiredArgsConstructor
public class DemoHelperController {

    private static final String LIVE_ACTIVITY_TITLE = "لقاء مفتوح: تجربة العميل المباشرة";

    private static final Map<String, String> PERSONA_EMAILS = Map.of(
            "STAFF", "staff@athar.cx.sa",
            "ACTIVE_MEMBER", "member@athar.cx.sa",
            "PENDING_PAYMENT", "fahad@athar.cx.sa",
            "GRACE_PERIOD", "abdullah@athar.cx.sa",
            "COMPANY_MEMBER", "company.demo@athar.cx.sa"
    );

    private final MembershipTierRepository tiers;
    private final OrganizationRepository organizations;
    private final MemberRepository members;
    private final MemberProfileRepository profiles;
    private final ActivityRepository activities;
    private final ActivityAttendanceRepository attendance;
    private final CESEvaluationRepository cesEvaluations;
    private final SupportTicketRepository supportTickets;
    private final MemberServiceOfferingRepository memberServices;
    private final UserDetailsService userDetailsService;
    private final CheckInCodeService checkInCodeService;
    private final KpiService kpiService;

    private final SecurityContextHolderStrategy securityContextStrategy =
            SecurityContextHolder.getContextHolderStrategy();
    private final SecurityContextRepository securityContextRepository =
            new HttpSessionSecurityContextRepository();

    public record StatusResponse(boolean enabled) {}

    public record SeedResponse(int membersCount, int activitiesCount, String liveActivityId) {}

    public record ImpersonateRequest(String persona) {}

    public record CheckInLinkResponse(String activityId, String token, String titleAr) {}

    @GetMapping("/status")
    public StatusResponse status() {
        return new StatusResponse(true);
    }

    @PostMapping("/seed")
    @Transactional
    public SeedResponse seed() {
        ensureSeedData(true);
        Activity live = ensureLiveActivity();
        kpiService.evict();
        return new SeedResponse((int) members.count(), (int) activities.count(), live.getId().toString());
    }

    @PostMapping("/impersonate")
    @Transactional
    public AuthController.Me impersonate(@RequestBody ImpersonateRequest req,
                                         HttpServletRequest request,
                                         HttpServletResponse response) {
        String persona = req != null && req.persona() != null ? req.persona().trim().toUpperCase() : "GUEST";
        ensureSeedData(false);

        if ("GUEST".equals(persona)) {
            HttpSession existing = request.getSession(false);
            if (existing != null) {
                existing.invalidate();
            }
            securityContextStrategy.clearContext();
            return new AuthController.Me(false, null, List.of());
        }

        String email = PERSONA_EMAILS.get(persona);
        if (email == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unknown demo persona: " + persona);
        }

        UserDetails user = userDetailsService.loadUserByUsername(email);
        UsernamePasswordAuthenticationToken auth =
                UsernamePasswordAuthenticationToken.authenticated(user, null, user.getAuthorities());

        request.getSession(true);
        SecurityContext context = securityContextStrategy.createEmptyContext();
        context.setAuthentication(auth);
        securityContextStrategy.setContext(context);
        securityContextRepository.saveContext(context, request, response);

        List<String> roles = new ArrayList<>();
        for (GrantedAuthority ga : user.getAuthorities()) {
            if (ga != null && ga.getAuthority() != null) {
                roles.add(ga.getAuthority());
            }
        }
        String memberStatus = members.findByEmailIgnoreCase(email)
                .map(m -> m.getStatus().name())
                .orElse(null);
        return new AuthController.Me(true, user.getUsername(), List.copyOf(roles), memberStatus);
    }

    @PostMapping("/checkin-link")
    @Transactional
    public CheckInLinkResponse checkInLink(Authentication auth) {
        ensureSeedData(false);
        Activity live = ensureLiveActivity();
        if (auth != null && auth.isAuthenticated()) {
            members.findByEmailIgnoreCase(auth.getName()).ifPresent(member -> {
                List<ActivityAttendance> rows = attendance.findByActivityIdOrderByAttendedAtDesc(live.getId());
                for (ActivityAttendance row : rows) {
                    if (row.getMember().getId().equals(member.getId())) {
                        attendance.delete(row);
                        int newPoints = Math.max(0, member.getPoints() - live.getPoints());
                        member.setPoints(newPoints);
                        members.save(member);
                    }
                }
            });
        }
        if (CheckInCodeService.ensureToken(live)) {
            activities.save(live);
        }
        return new CheckInLinkResponse(live.getId().toString(), live.getCheckinToken(), live.getTitleAr());
    }

    private Activity ensureLiveActivity() {
        Instant now = Instant.now();
        List<Activity> all = activities.findAll();
        for (Activity a : all) {
            if (LIVE_ACTIVITY_TITLE.equals(a.getTitleAr())) {
                a.setStartsAt(now.minus(Duration.ofMinutes(15)));
                return activities.save(a);
            }
        }
        Activity live = new Activity();
        live.setTitleAr(LIVE_ACTIVITY_TITLE);
        live.setType(Activity.Type.EVENT);
        live.setStartsAt(now.minus(Duration.ofMinutes(15)));
        live.setPoints(50);
        return activities.save(live);
    }

    private void ensureSeedData(boolean resetStatefulPersonas) {
        MembershipTier affiliate = ensureTier("AFFILIATE", "منتسب", "Affiliate", 25000, Member.AccountType.INDIVIDUAL,
                "بطاقة عضوية المنتسب، المشاركة في أنشطة الجمعية وفعالياتها، خصومات وعروض من شركاء الجمعية");
        MembershipTier ambassador = ensureTier("AMBASSADOR", "سفير", "Ambassador", 75000, Member.AccountType.INDIVIDUAL,
                "بطاقة عضوية السفير، الانضمام إلى أنشطة الجمعية وفعالياتها الحصرية، خصومات وعروض من شركاء الجمعية، ترحيب شخصي على وسائل التواصل الاجتماعي");
        MembershipTier supporter = ensureTier("SUPPORTER", "داعم", "Supporter", 10000000, Member.AccountType.COMPANY,
                "بطاقة عضوية الداعم، المشاركة في أنشطة الجمعية وفعالياتها، خصومات وعروض من شركاء الجمعية، ترحيب رسمي على وسائل التواصل الاجتماعي والبريد الإلكتروني وبوابة الجمعية، الحق في حضور الجمعية العمومية والتصويت فيها");

        Organization org1 = ensureOrg("شركة الريادة لتجربة العميل", "7001234567", "هند العنزي", "+966559876543");
        Organization org2 = ensureOrg("شركة الأفق للحلول", "7001112223", "ماجد الزهراني", "+966555678901");

        Instant now = Instant.now();
        Member staff = upsertMember("ATH-00000001", "مشرف", "عمليات أثر", "Athar", "Operations Staff",
                "1012345672", "staff@athar.cx.sa", "+966500000001", Member.Gender.MALE,
                Member.Role.STAFF, affiliate, Member.Status.ACTIVE, Member.AccountType.INDIVIDUAL, null,
                0, now.minus(Duration.ofDays(90)), now.plus(Duration.ofDays(275)), Set.of(), false);

        Member sara = upsertMember("ATH-00001001", "سارة", "العتيبي", "Sara", "Al-Otaibi",
                "1023456781", "member@athar.cx.sa", "+966551234567", Member.Gender.FEMALE,
                Member.Role.MEMBER, ambassador, Member.Status.ACTIVE, Member.AccountType.INDIVIDUAL, null,
                145, now.minus(Duration.ofDays(30)), now.plus(Duration.ofDays(335)),
                Set.of("WELCOME", "VOLUNTEER", "VOICE_OF_CUSTOMER"), false);

        Member noura = upsertMember("ATH-00001002", "نورة", "الشهري", "Noura", "Al-Shehri",
                "1034567899", "noura@athar.cx.sa", "+966552345678", Member.Gender.FEMALE,
                Member.Role.MEMBER, ambassador, Member.Status.ACTIVE, Member.AccountType.INDIVIDUAL, null,
                210, now.minus(Duration.ofDays(60)), now.plus(Duration.ofDays(305)),
                Set.of("WELCOME", "VOICE_OF_CUSTOMER"), false);

        upsertMember("ATH-00001003", "فهد", "الدوسري", "Fahad", "Al-Dosari",
                "1045678909", "fahad@athar.cx.sa", "+966553456789", Member.Gender.MALE,
                Member.Role.MEMBER, ambassador, Member.Status.PENDING_PAYMENT, Member.AccountType.INDIVIDUAL, null,
                0, null, null, Set.of(), resetStatefulPersonas);

        upsertMember("ATH-00001007", "عبدالله", "القحطاني", "Abdullah", "Al-Qahtani",
                "1089012346", "abdullah@athar.cx.sa", "+966557890123", Member.Gender.MALE,
                Member.Role.MEMBER, ambassador, Member.Status.GRACE_PERIOD, Member.AccountType.INDIVIDUAL, null,
                120, now.minus(Duration.ofDays(370)), now.minus(Duration.ofDays(5)),
                Set.of("WELCOME", "VOLUNTEER"), resetStatefulPersonas);

        Member hind = upsertMember("ATH-00001010", "هند", "العنزي", "Hind", "Al-Anazi",
                "1112345671", "company.demo@athar.cx.sa", "+966552223344", Member.Gender.FEMALE,
                Member.Role.MEMBER, supporter, Member.Status.ACTIVE, Member.AccountType.COMPANY, org1,
                90, now.minus(Duration.ofDays(20)), now.plus(Duration.ofDays(345)),
                Set.of("WELCOME", "VOICE_OF_CUSTOMER"), false);

        Member majed = upsertMember("ATH-00001005", "ماجد", "الزهراني", "Majed", "Al-Zahrani",
                "1067890127", "majed@athar.cx.sa", "+966555678901", Member.Gender.MALE,
                Member.Role.MEMBER, supporter, Member.Status.ACTIVE, Member.AccountType.COMPANY, org2,
                40, now.minus(Duration.ofDays(45)), now.plus(Duration.ofDays(320)),
                Set.of("WELCOME"), false);

        upsertMember("ATH-00001012", "خالد", "الدوسري", "Khaled", "Al-Dosari",
                "1134567898", "applicant.review@athar.cx.sa", "+966554445566", Member.Gender.MALE,
                Member.Role.MEMBER, affiliate, Member.Status.PENDING_REVIEW, Member.AccountType.INDIVIDUAL, null,
                0, null, null, Set.of(), resetStatefulPersonas);

        upsertMember("ATH-00001013", "مها", "البقمي", "Maha", "Al-Buqami",
                "1145678908", "applicant.review2@athar.cx.sa", "+966555556677", Member.Gender.FEMALE,
                Member.Role.MEMBER, ambassador, Member.Status.PENDING_REVIEW, Member.AccountType.INDIVIDUAL, null,
                0, null, null, Set.of(), resetStatefulPersonas);

        ensureDirectoryProfile(sara,
                "مستشارة تجربة العميل والتحول الرقمي، مهتمة ببناء رحلات المستفيدين وقياس الأثر.",
                new String[]{"تصميم رحلة العميل", "قياس رضا العملاء", "حوكمة الخدمة"}, true);
        ensureDirectoryProfile(noura,
                "متخصصة في قياس سهولة التعامل (CES) وتحليل ملاحظات العملاء لتحسين الخدمات.",
                new String[]{"مؤشر جهد العميل", "صوت العميل", "تحليل البيانات"}, true);

        ensureActivity("ملتقى تجربة العميل السنوي بالرياض", Activity.Type.EVENT, now.plus(Duration.ofDays(7)), 50);
        ensureActivity("ورشة تصميم رحلة المستفيد", Activity.Type.WORKSHOP, now.plus(Duration.ofDays(14)), 30);
        ensureActivity("مبادرة التطوع لاستطلاع رضا الزوار", Activity.Type.VOLUNTEER, now.plus(Duration.ofDays(21)), 75);
        ensureLiveActivity();

        if (cesEvaluations.count() == 0) {
            CESEvaluation e1 = new CESEvaluation();
            e1.setMember(sara);
            e1.setTouchpoint("ONBOARDING");
            e1.setScore((short) 7);
            e1.setComment("عملية التسجيل واضحة وسريعة.");
            cesEvaluations.save(e1);

            CESEvaluation e2 = new CESEvaluation();
            e2.setMember(noura);
            e2.setTouchpoint("MEMBER_PORTAL");
            e2.setScore((short) 6);
            e2.setComment("لوحة العضو مرتبة وواضحة.");
            cesEvaluations.save(e2);
        }

        if (supportTickets.count() == 0) {
            SupportTicket t1 = new SupportTicket();
            t1.setDepartment(SupportTicket.Department.FINANCE);
            t1.setIntent("INFORMATIONAL");
            t1.setSummaryAr("احتساب فرق الرسوم عند الترقية لعضوية السفير");
            t1.setQuestionRedacted("السلام عليكم، أنا حالياً مشترك في عضوية المنتسب وأرغب بالترقية إلى عضوية السفير. هل أدفع الفرق فقط أم الرسوم كاملة، وهل يمكن استرداد المتبقي من اشتراكي الحالي؟");
            t1.setStatus(SupportTicket.Status.OPEN);
            t1.setPriority(SupportTicket.Priority.HIGH);
            supportTickets.save(t1);

            SupportTicket t2 = new SupportTicket();
            t2.setDepartment(SupportTicket.Department.MEMBERSHIP);
            t2.setIntent("INFORMATIONAL");
            t2.setSummaryAr("متطلبات تسجيل المنشآت في الفئة الذهبية");
            t2.setQuestionRedacted("مساء الخير، نود تسجيل شركتنا في فئة المنشآت الذهبية. ما هي المستندات المطلوبة، وكم تستغرق مراجعة الطلب بعد السداد؟");
            t2.setStatus(SupportTicket.Status.IN_PROGRESS);
            t2.setAssignedTo(staff.getId());
            supportTickets.save(t2);

            SupportTicket t3 = new SupportTicket();
            t3.setDepartment(SupportTicket.Department.EVENTS);
            t3.setIntent("INFORMATIONAL");
            t3.setSummaryAr("تحديث شهادة حضور ملتقى تجربة العميل");
            t3.setQuestionRedacted("السلام عليكم، حضرت ملتقى تجربة العميل السنوي بالرياض وسجّلت الحضور عبر رمز QR، متى تصدر شهادة الحضور وتُضاف نقاط الفعالية إلى لوحة العضو؟");
            t3.setStatus(SupportTicket.Status.OPEN);
            t3.setPriority(SupportTicket.Priority.NORMAL);
            t3.setMemberId(sara.getId());
            t3.setMembershipNumber(sara.getMembershipNumber());
            t3.setRequesterName(sara.getFullNameAr());
            t3.setRequesterEmail(sara.getEmail());
            supportTickets.save(t3);
        }

        if (memberServices.count() == 0) {
            seedService(hind, "مراجعة وتصميم رحلة العميل الرقمية",
                    "تحليل شامل لنقاط التماس الرقمية مع خريطة رحلة محدثة وتوصيات عملية قابلة للتنفيذ لرفع رضا المستفيدين.",
                    MemberServiceOffering.ServiceType.PAID, "تصميم الرحلات", MemberServiceOffering.DeliveryMode.REMOTE,
                    450000, MemberServiceOffering.ApprovalStatus.APPROVED, now.minus(Duration.ofDays(5)));
            seedService(hind, "ورشة بناء برنامج صوت العميل (VoC)",
                    "ورشة تطبيقية لفرق تجربة العميل لتأسيس قنوات الاستماع وتحليل الملاحظات وربط مؤشرات CES وNPS بالأهداف التشغيلية.",
                    MemberServiceOffering.ServiceType.PAID, "قياس الأثر", MemberServiceOffering.DeliveryMode.HYBRID,
                    850000, MemberServiceOffering.ApprovalStatus.APPROVED, now.minus(Duration.ofDays(3)));
            seedService(hind, "جلسة تشخيص تطوعية للجهات غير الربحية",
                    "جلسة استشارية مجانية مدتها 60 دقيقة لمراجعة تحديات تجربة المستفيد لدى الجمعيات والمبادرات غير الربحية الأعضاء.",
                    MemberServiceOffering.ServiceType.VOLUNTEER, "استشارات", MemberServiceOffering.DeliveryMode.REMOTE,
                    null, MemberServiceOffering.ApprovalStatus.APPROVED, now.minus(Duration.ofDays(2)));
            seedService(majed, "تقييم سهولة التعامل ومؤشر جهد العميل (CES)",
                    "اختبار عملي لمسارات الطلب والدعم مع تقرير يحدد مواطن الاحتكاك وأولويات التحسين السريعة خلال أسبوعين.",
                    MemberServiceOffering.ServiceType.PAID, "قياس الأثر", MemberServiceOffering.DeliveryMode.REMOTE,
                    300000, MemberServiceOffering.ApprovalStatus.APPROVED, now.minus(Duration.ofDays(4)));
            seedService(majed, "تدريب فرق الصفوف الأمامية على معايير الخدمة",
                    "برنامج تدريبي حضوري مخصص لرفع مهارات التواصل ومعالجة الشكاوى وتحسين جودة التفاعل اليومي مع العملاء.",
                    MemberServiceOffering.ServiceType.PAID, "تدريب", MemberServiceOffering.DeliveryMode.IN_PERSON,
                    null, MemberServiceOffering.ApprovalStatus.APPROVED, now.minus(Duration.ofDays(1)));
            seedService(majed, "مراجعة تطوعية لسياسات ومعايير الشكاوى",
                    "مبادرة تطوعية لمراجعة أدلة التعامل مع الشكاوى ومقترحات التصعيد للمنشآت الناشئة الأعضاء في الجمعية.",
                    MemberServiceOffering.ServiceType.VOLUNTEER, "حوكمة الخدمة", MemberServiceOffering.DeliveryMode.REMOTE,
                    null, MemberServiceOffering.ApprovalStatus.PENDING, null);
        }
    }

    private void seedService(Member provider, String title, String description,
                             MemberServiceOffering.ServiceType type, String category,
                             MemberServiceOffering.DeliveryMode mode, Integer priceHalalas,
                             MemberServiceOffering.ApprovalStatus status, Instant reviewedAt) {
        MemberServiceOffering o = new MemberServiceOffering();
        o.setProvider(provider);
        o.setTitle(title);
        o.setDescription(description);
        o.setServiceType(type);
        o.setCategory(category);
        o.setDeliveryMode(mode);
        o.setPriceHalalas(priceHalalas);
        o.setActive(true);
        o.setApprovalStatus(status);
        o.setReviewedAt(reviewedAt);
        memberServices.save(o);
    }

    private MembershipTier ensureTier(String code, String nameAr, String nameEn, int feeHalalas,
                                      Member.AccountType audience, String benefitsAr) {
        return tiers.findByCode(code).orElseGet(() -> {
            MembershipTier t = new MembershipTier();
            t.setCode(code);
            t.setNameAr(nameAr);
            t.setNameEn(nameEn);
            t.setAnnualFeeHalalas(feeHalalas);
            t.setAudience(audience);
            t.setStatus(MembershipTier.Status.PUBLISHED);
            t.setVisibility(MembershipTier.Visibility.PUBLIC);
            t.setBenefitsAr(benefitsAr);
            return tiers.save(t);
        });
    }

    private Organization ensureOrg(String name, String unifiedNumber, String repName, String repMobile) {
        return organizations.findByUnifiedNumber(unifiedNumber).orElseGet(() -> {
            Organization o = new Organization();
            o.setCompanyName(name);
            o.setUnifiedNumber(unifiedNumber);
            o.setRepresentativeName(repName);
            o.setRepresentativeMobile(repMobile);
            return organizations.save(o);
        });
    }

    private Member upsertMember(String membershipNumber, String firstAr, String lastAr,
                                String firstEn, String lastEn, String nationalId,
                                String email, String phone, Member.Gender gender,
                                Member.Role role, MembershipTier tier, Member.Status status,
                                Member.AccountType accountType, Organization org,
                                int points, Instant joinedAt, Instant expiresAt,
                                Set<String> badges, boolean forceResetStatus) {
        return members.findByEmailIgnoreCase(email).map(existing -> {
            if (forceResetStatus) {
                existing.setStatus(status);
                existing.setTier(tier);
                existing.setJoinedAt(joinedAt);
                existing.setExpiresAt(expiresAt);
                return members.save(existing);
            }
            return existing;
        }).orElseGet(() -> {
            Member m = new Member();
            m.setMembershipNumber(membershipNumber);
            m.setFirstNameAr(firstAr);
            m.setLastNameAr(lastAr);
            m.setFullNameAr(firstAr + " " + lastAr);
            m.setFirstNameEn(firstEn);
            m.setLastNameEn(lastEn);
            m.setFullNameEn(firstEn + " " + lastEn);
            m.setNationalId(nationalId);
            m.setBirthDate(LocalDate.of(1992, 5, 15));
            m.setGender(gender);
            m.setEmail(email);
            m.setPhone(phone);
            m.setMobileVerified(status == Member.Status.ACTIVE || status == Member.Status.GRACE_PERIOD);
            m.setPasswordHash("{noop}Athar2026!");
            m.setRole(role);
            m.setTier(tier);
            m.setStatus(status);
            m.setAccountType(accountType);
            m.setOrganization(org);
            m.setAgreedPrivacy(true);
            m.setAgreedTerms(true);
            m.setNewsletterOptIn(true);
            m.setPaymentReference("demo-pay-" + membershipNumber.toLowerCase());
            m.setQrToken("demo-qr-" + membershipNumber.toLowerCase());
            m.setPoints(points);
            m.setJoinedAt(joinedAt);
            m.setExpiresAt(expiresAt);
            m.getBadges().addAll(badges);
            return members.save(m);
        });
    }

    private void ensureDirectoryProfile(Member m, String bioAr, String[] specialties, boolean speaker) {
        if (m.getId() == null || profiles.existsById(m.getId())) {
            return;
        }
        MemberProfile p = new MemberProfile();
        p.setMemberId(m.getId());
        p.setBioAr(bioAr);
        p.setSpecialties(specialties);
        p.setShowInDirectory(true);
        p.setSpeakerAvailable(speaker);
        p.setUpdatedAt(Instant.now());
        profiles.save(p);
    }

    private void ensureActivity(String titleAr, Activity.Type type, Instant startsAt, int points) {
        for (Activity existing : activities.findAll()) {
            if (titleAr.equals(existing.getTitleAr())) {
                return;
            }
        }
        Activity a = new Activity();
        a.setTitleAr(titleAr);
        a.setType(type);
        a.setStartsAt(startsAt);
        a.setPoints(points);
        activities.save(a);
    }
}
