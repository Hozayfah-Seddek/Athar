package sa.cx.athar.ai.skill;

import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.guardrails.PrivacyFilter;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;

/**
 * Registry of Athar platform routes, web paths, descriptions, and role access rules.
 * Empowers the AI assistant with navigation suggestions and deep-links.
 */
@Component
@ConditionalOnAiEnabled
public class SitemapRegistry {

    public record SitemapEntry(
            String pageKey,
            String path,
            String titleAr,
            String titleEn,
            List<String> requiredRoles
    ) {}

    private final Map<String, SitemapEntry> entries = Map.ofEntries(
            Map.entry("nav.tiers", new SitemapEntry("nav.tiers", "/tiers", "مقارنة فئات العضوية والمزايا", "Tier Comparison", List.of())),
            Map.entry("nav.register", new SitemapEntry("nav.register", "/register", "نموذج الانتساب والتسجيل الجديد", "Registration Wizard", List.of())),
            Map.entry("nav.login", new SitemapEntry("nav.login", "/login", "تسجيل الدخول", "Login", List.of())),
            Map.entry("nav.member", new SitemapEntry("nav.member", "/member", "لوحة تحكم العضو والبطاقة الرقمية", "Member Dashboard", List.of("ROLE_MEMBER", "ROLE_STAFF"))),
            Map.entry("nav.member_tickets", new SitemapEntry("nav.member_tickets", "/member/tickets", "تذاكر الدعم الخاصة بي", "My Support Tickets", List.of("ROLE_MEMBER"))),
            Map.entry("nav.checkin", new SitemapEntry("nav.checkin", "/checkin", "تسجيل الحضور للفعاليات", "Event Check-in", List.of("ROLE_MEMBER", "ROLE_STAFF"))),
            Map.entry("nav.directory", new SitemapEntry("nav.directory", "/directory", "دليل الأعضاء والمنشآت", "Members & Organizations Directory", List.of())),
            Map.entry("nav.studio", new SitemapEntry("nav.studio", "/studio", "استوديو بطاقة لينكد إن التفاعلي", "LinkedIn Card Studio", List.of("ROLE_MEMBER", "ROLE_STAFF"))),
            Map.entry("nav.admin", new SitemapEntry("nav.admin", "/admin", "لوحة العمليات والمؤشرات التنفيذية", "Admin KPI Dashboard", List.of("ROLE_STAFF"))),
            Map.entry("nav.admin_applications", new SitemapEntry("nav.admin_applications", "/admin/applications", "إدارة طلبات الانتساب والعضويات", "Applications Review", List.of("ROLE_STAFF"))),
            Map.entry("nav.admin_tiers", new SitemapEntry("nav.admin_tiers", "/admin/tiers", "محرر فئات العضوية والرسوم", "Tier Editor", List.of("ROLE_STAFF"))),
            Map.entry("nav.admin_domains", new SitemapEntry("nav.admin_domains", "/admin/domains", "إدارة المجالات والتصنيفات", "CX Domains Manager", List.of("ROLE_STAFF"))),
            Map.entry("nav.admin_activities", new SitemapEntry("nav.admin_activities", "/admin/activities", "إدارة الفعاليات وتسجيل الحضور بالرمز", "Activity Management", List.of("ROLE_STAFF"))),
            Map.entry("nav.admin_tickets", new SitemapEntry("nav.admin_tickets", "/admin/tickets", "تذاكر الدعم والمسائل المعلقة", "Ticket Triage", List.of("ROLE_STAFF"))),
            Map.entry("nav.admin_bylaws", new SitemapEntry("nav.admin_bylaws", "/admin/bylaws", "إدارة وفهرسة لوائح الجمعية", "Bylaws Manager", List.of("ROLE_STAFF")))
    );

    public Optional<SitemapEntry> findByPageKey(String pageKey) {
        if (pageKey == null) return Optional.empty();
        return Optional.ofNullable(entries.get(pageKey.toLowerCase(Locale.ROOT)));
    }

    public Optional<SitemapEntry> findMatchByQuery(String query) {
        return findMatchByQuery(query, null);
    }

    public Optional<SitemapEntry> findMatchByQuery(String query, Authentication auth) {
        if (query == null || query.isBlank()) return Optional.empty();
        String q = PrivacyFilter.stripArabicDiacritics(query).toLowerCase(Locale.ROOT);

        // Direct path match (longest path first so /admin/tickets beats /admin)
        SitemapEntry directMatch = entries.values().stream()
                .filter(e -> q.contains(e.path().toLowerCase(Locale.ROOT)))
                .max((a, b) -> Integer.compare(a.path().length(), b.path().length()))
                .orElse(null);
        if (directMatch != null) {
            return Optional.of(directMatch);
        }

        if (q.contains("تسجيل الحضور") || q.contains("كود الحضور") || q.contains("checkin") || q.contains("check-in")) {
            return Optional.of(entries.get("nav.checkin"));
        }
        if (q.contains("تسجيل دخول") || q.contains("تسجيل الدخول") || q.contains("دخول") || q.contains("login") || q.contains("signin") || q.contains("sign in")) {
            return Optional.of(entries.get("nav.login"));
        }
        if (q.contains("طلبات الانتساب") || q.contains("طلبات العضوية") || q.contains("applications")) {
            return Optional.of(entries.get("nav.admin_applications"));
        }
        if (q.contains("سجل") || q.contains("تسجيل") || q.contains("register") || q.contains("انضمام") || q.contains("اشتراك") || q.contains("signup") || q.contains("sign up")) {
            return Optional.of(entries.get("nav.register"));
        }
        if (q.contains("فئات") || q.contains("رسوم") || q.contains("مقارنة") || q.contains("tier") || q.contains("اسعار") || q.contains("باقات")) {
            return Optional.of(entries.get("nav.tiers"));
        }
        if (q.contains("دليل") || q.contains("directory") || q.contains("منشآت") || q.contains("خبراء")) {
            return Optional.of(entries.get("nav.directory"));
        }
        if (q.contains("مجالات") || q.contains("تصنيفات") || q.contains("domains")) {
            return Optional.of(entries.get("nav.admin_domains"));
        }
        if (q.contains("بطاقة") || q.contains("بطاقتي") || q.contains("عضويتي") || q.contains("حسابي")
                || q.contains("لوحة العضو") || q.contains("dashboard") || q.contains("الملف الشخصي")) {
            return Optional.of(entries.get("nav.member"));
        }
        if (q.contains("لينكد") || q.contains("linkedin") || q.contains("كرت") || q.contains("استوديو") || q.contains("شهادة")) {
            return Optional.of(entries.get("nav.studio"));
        }
        if (q.contains("ادارة") || q.contains("إدارة") || q.contains("مؤشرات") || q.contains("kpi") || q.contains("admin")) {
            return Optional.of(entries.get("nav.admin"));
        }
        if (q.contains("حضور") || q.contains("فعاليات") || q.contains("فعالية") || q.contains("activities") || q.contains("event")) {
            return Optional.of(entries.get("nav.admin_activities"));
        }
        if (q.contains("تذاكر") || q.contains("تذاكري") || q.contains("تذكرة") || q.contains("شكاوى") || q.contains("tickets") || q.contains("دعم")) {
            boolean isStaff = auth != null && auth.getAuthorities().stream()
                    .anyMatch(a -> "ROLE_STAFF".equals(a.getAuthority()));
            return Optional.of(entries.get(isStaff ? "nav.admin_tickets" : "nav.member_tickets"));
        }
        return Optional.empty();
    }

    public Map<String, SitemapEntry> getAllEntries() {
        return Map.copyOf(entries);
    }
}
