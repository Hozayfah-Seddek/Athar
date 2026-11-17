package sa.cx.athar.controller;

import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.web.csrf.CsrfToken;

import java.util.Arrays;
import java.util.Collection;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class AuthControllerTest {

    private final AuthController controller = new AuthController();
    private final CsrfToken csrfToken = mock(CsrfToken.class);

    @Test
    void me_shouldReturnUnauthenticatedWhenAuthIsNull() {
        AuthController.Me me = controller.me(null, csrfToken);
        assertThat(me.authenticated()).isFalse();
        assertThat(me.username()).isNull();
        assertThat(me.roles()).isEmpty();
    }

    @Test
    void me_shouldReturnUnauthenticatedForAnonymousToken() {
        AnonymousAuthenticationToken anon = mock(AnonymousAuthenticationToken.class);
        AuthController.Me me = controller.me(anon, csrfToken);
        assertThat(me.authenticated()).isFalse();
    }

    @Test
    @SuppressWarnings({"rawtypes", "unchecked"})
    void me_shouldOmitNullAuthoritiesAndNullAuthorityNamesWithoutNpe() {
        GrantedAuthority nullNameAuthority = () -> null;
        GrantedAuthority validAuthority = new SimpleGrantedAuthority("ROLE_MEMBER");

        Authentication auth = mock(Authentication.class);
        when(auth.getName()).thenReturn("user@athar.sa");
        when(auth.getAuthorities()).thenReturn((Collection) Arrays.asList(validAuthority, nullNameAuthority, null));

        AuthController.Me me = controller.me(auth, csrfToken);
        assertThat(me.authenticated()).isTrue();
        assertThat(me.username()).isEqualTo("user@athar.sa");
        assertThat(me.roles()).containsExactly("ROLE_MEMBER");
    }
}
