package sa.cx.athar.ai.skill;

import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class SitemapRegistryTest {

    private final SitemapRegistry registry = new SitemapRegistry();

    @Test
    void findByPageKey_shouldFindEntry() {
        var entry = registry.findByPageKey("nav.tiers");
        assertThat(entry).isPresent();
        assertThat(entry.get().path()).isEqualTo("/tiers");
    }

    @Test
    void findMatchByQuery_shouldMatchCommonQueries() {
        var registerMatch = registry.findMatchByQuery("كيف أسجل حساب جديد؟");
        assertThat(registerMatch).isPresent();
        assertThat(registerMatch.get().path()).isEqualTo("/register");

        var tierMatch = registry.findMatchByQuery("ما هي أسعار الفئات؟");
        assertThat(tierMatch).isPresent();
        assertThat(tierMatch.get().path()).isEqualTo("/tiers");
    }

    @Test
    void findMatchByQuery_shouldRouteLoginQueriesToLoginNotRegister() {
        // Regression: "تسجيل الدخول" contains "تسجيل" but must route to /login, not /register
        var loginMatch = registry.findMatchByQuery("أين تسجيل الدخول؟");
        assertThat(loginMatch).isPresent();
        assertThat(loginMatch.get().path()).isEqualTo("/login");
    }

    @Test
    void findMatchByQuery_shouldRouteTicketsByRoleAndNotHijackBareMembershipWord() {
        Authentication memberAuth = new UsernamePasswordAuthenticationToken(
                "member@athar.sa", "secret", List.of(new SimpleGrantedAuthority("ROLE_MEMBER")));
        Authentication staffAuth = new UsernamePasswordAuthenticationToken(
                "staff@athar.sa", "secret", List.of(new SimpleGrantedAuthority("ROLE_STAFF")));

        assertThat(registry.findMatchByQuery("أين تذاكر الدعم؟", memberAuth))
                .get().extracting(SitemapRegistry.SitemapEntry::path).isEqualTo("/member/tickets");
        assertThat(registry.findMatchByQuery("أين تذاكر الدعم؟", staffAuth))
                .get().extracting(SitemapRegistry.SitemapEntry::path).isEqualTo("/admin/tickets");
        assertThat(registry.findMatchByQuery("تسجيل الحضور", memberAuth))
                .get().extracting(SitemapRegistry.SitemapEntry::path).isEqualTo("/checkin");
        assertThat(registry.findMatchByQuery("أين أجد شروط العضوية؟", memberAuth)).isEmpty();
    }
}
