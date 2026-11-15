package sa.cx.athar.controller;

import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Login/logout are handled by Spring Security (see SecurityConfig). */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public record Me(boolean authenticated, String username, List<String> roles) {}

    /** Also primes the XSRF-TOKEN cookie; the SPA calls this on startup and after login. */
    @GetMapping("/me")
    public Me me(Authentication auth, CsrfToken csrf) {
        csrf.getToken();
        if (auth == null || auth instanceof AnonymousAuthenticationToken) return new Me(false, null, List.of());
        return new Me(true, auth.getName(),
                auth.getAuthorities().stream().map(GrantedAuthority::getAuthority).toList());
    }
}
