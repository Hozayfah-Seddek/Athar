package sa.cx.athar.ai.skill;

import org.junit.jupiter.api.Test;
import org.springframework.aop.framework.ProxyFactory;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.skill.annotation.RequiresRole;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class AuthorizationCheckerTest {

    private final AuthorizationChecker checker = new AuthorizationChecker();

    private static class PublicSkill implements Skill {
        @Override
        public String getName() { return "PUBLIC"; }
        @Override
        public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
            return new ChatResponseDTO("ok", List.of(), "PUBLIC", "MEMBERSHIP", null);
        }
    }

    @RequiresRole("ROLE_STAFF")
    private static class StaffClassSkill implements Skill {
        @Override
        public String getName() { return "STAFF_CLASS"; }
        @Override
        public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
            return new ChatResponseDTO("staff ok", List.of(), "STAFF_CLASS", "MEMBERSHIP", null);
        }
    }

    private static class StaffMethodSkill implements Skill {
        @Override
        public String getName() { return "STAFF_METHOD"; }
        @Override
        @RequiresRole("ROLE_STAFF")
        public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
            return new ChatResponseDTO("staff method ok", List.of(), "STAFF_METHOD", "MEMBERSHIP", null);
        }
    }

    @Test
    void isAuthorized_shouldAllowPublicSkillWithoutAuth() {
        assertThat(checker.isAuthorized(new PublicSkill(), null)).isTrue();
    }

    @Test
    void isAuthorized_shouldRejectClassProtectedSkillWhenUnauthenticated() {
        assertThat(checker.isAuthorized(new StaffClassSkill(), null)).isFalse();
    }

    @Test
    void isAuthorized_shouldRejectClassProtectedSkillWhenLackingRole() {
        Authentication memberAuth = new UsernamePasswordAuthenticationToken(
                "member@example.com", "pass", List.of(new SimpleGrantedAuthority("ROLE_MEMBER")));
        assertThat(checker.isAuthorized(new StaffClassSkill(), memberAuth)).isFalse();
    }

    @Test
    void isAuthorized_shouldAllowClassProtectedSkillWhenRoleMatches() {
        Authentication staffAuth = new UsernamePasswordAuthenticationToken(
                "staff@example.com", "pass", List.of(new SimpleGrantedAuthority("ROLE_STAFF")));
        assertThat(checker.isAuthorized(new StaffClassSkill(), staffAuth)).isTrue();
    }

    @Test
    void isAuthorized_shouldRejectMethodProtectedSkillWhenLackingRole() {
        Authentication memberAuth = new UsernamePasswordAuthenticationToken(
                "member@example.com", "pass", List.of(new SimpleGrantedAuthority("ROLE_MEMBER")));
        assertThat(checker.isAuthorized(new StaffMethodSkill(), memberAuth)).isFalse();
    }

    @Test
    void isAuthorized_shouldAllowMethodProtectedSkillWhenRoleMatches() {
        Authentication staffAuth = new UsernamePasswordAuthenticationToken(
                "staff@example.com", "pass", List.of(new SimpleGrantedAuthority("ROLE_STAFF")));
        assertThat(checker.isAuthorized(new StaffMethodSkill(), staffAuth)).isTrue();
    }

    @Test
    void isAuthorized_shouldResolveAnnotationsOnSpringProxiedBean() {
        ProxyFactory factory = new ProxyFactory(new StaffClassSkill());
        factory.setInterfaces(Skill.class);
        Skill proxied = (Skill) factory.getProxy();

        // Unauthenticated denied
        assertThat(checker.isAuthorized(proxied, null)).isFalse();

        // Unauthorized member denied
        Authentication memberAuth = new UsernamePasswordAuthenticationToken(
                "member@example.com", "pass", List.of(new SimpleGrantedAuthority("ROLE_MEMBER")));
        assertThat(checker.isAuthorized(proxied, memberAuth)).isFalse();

        // Authorized staff allowed
        Authentication staffAuth = new UsernamePasswordAuthenticationToken(
                "staff@example.com", "pass", List.of(new SimpleGrantedAuthority("ROLE_STAFF")));
        assertThat(checker.isAuthorized(proxied, staffAuth)).isTrue();
    }

    private interface RestrictedSkill extends Skill {
        @Override
        @RequiresRole("ROLE_STAFF")
        ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth);
    }

    private abstract static class BaseSkill implements Skill {
        @Override
        public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
            return new ChatResponseDTO("base", List.of(), "BASE", "MEMBERSHIP", null);
        }
    }

    private static class ConcreteSkill extends BaseSkill implements RestrictedSkill {
        @Override
        public String getName() {
            return "CONCRETE_RESTRICTED";
        }
    }

    @Test
    void isAuthorized_shouldDetectInterfaceAnnotationOnConcreteClassInheritingBaseClass() {
        ConcreteSkill concrete = new ConcreteSkill();

        // Unauthenticated access must be denied based on RestrictedSkill.execute @RequiresRole
        assertThat(checker.isAuthorized(concrete, null)).isFalse();

        Authentication staffAuth = new UsernamePasswordAuthenticationToken(
                "staff@example.com", "pass", List.of(new SimpleGrantedAuthority("ROLE_STAFF")));
        assertThat(checker.isAuthorized(concrete, staffAuth)).isTrue();
    }
}
