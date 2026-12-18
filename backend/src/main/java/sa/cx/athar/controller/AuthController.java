package sa.cx.athar.controller;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import sa.cx.athar.repository.MemberRepository;

import java.util.ArrayList;
import java.util.List;

/** Login/logout are handled by Spring Security (see SecurityConfig). */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public record Me(boolean authenticated, String username, List<String> roles, String memberStatus, String accountType) {
        public Me(boolean authenticated, String username, List<String> roles) {
            this(authenticated, username, roles, null, null);
        }

        public Me(boolean authenticated, String username, List<String> roles, String memberStatus) {
            this(authenticated, username, roles, memberStatus, null);
        }
    }

    private final MemberRepository members;

    public AuthController() {
        this((MemberRepository) null);
    }

    @Autowired
    public AuthController(ObjectProvider<MemberRepository> membersProvider) {
        this(membersProvider != null ? membersProvider.getIfAvailable() : null);
    }

    private AuthController(MemberRepository members) {
        this.members = members;
    }

    /** Also primes the XSRF-TOKEN cookie; the SPA calls this on startup and after login. */
    @GetMapping("/me")
    public Me me(Authentication auth, CsrfToken csrf) {
        csrf.getToken();
        if (auth == null || auth instanceof AnonymousAuthenticationToken) {
            return new Me(false, null, List.of(), null, null);
        }
        List<String> roles = new ArrayList<>();
        for (GrantedAuthority ga : auth.getAuthorities()) {
            if (ga != null && ga.getAuthority() != null) {
                roles.add(ga.getAuthority());
            }
        }
        var memberOpt = members != null
                ? members.findByEmailIgnoreCase(auth.getName())
                : java.util.Optional.<sa.cx.athar.model.Member>empty();
        String memberStatus = memberOpt.map(m -> m.getStatus().name()).orElse(null);
        String accountType = memberOpt.map(m -> m.getAccountType() != null ? m.getAccountType().name() : null).orElse(null);
        return new Me(true, auth.getName(), List.copyOf(roles), memberStatus, accountType);
    }
}
