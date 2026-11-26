package sa.cx.athar.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import sa.cx.athar.model.Member;
import sa.cx.athar.repository.MemberRepository;

/**
 * Session-cookie auth (SPA and API share one origin on port 8080, so no JWT storage in the browser).
 * Access rules (role + attribute):
 *   /api/public/**, /api/auth/**, /api/ai/chat -> anyone (staff AI commands re-check ROLE_STAFF)
 *   /api/admin/**, /api/ai/admin/**         -> ROLE_STAFF
 *   /api/**                                  -> authenticated; member endpoints scope data to the principal
 *   everything else                          -> SPA static assets
 */
@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/public/**", "/api/auth/**", "/api/ai/chat").permitAll()
                        .requestMatchers("/api/admin/**", "/api/ai/admin/**").hasRole("STAFF")
                        .requestMatchers("/api/**").authenticated()
                        .anyRequest().permitAll())
                // XSRF-TOKEN cookie + X-XSRF-TOKEN header: matches Angular HttpClient defaults.
                .csrf(csrf -> csrf.spa().ignoringRequestMatchers("/api/public/webhooks/**"))
                .formLogin(form -> form
                        .loginProcessingUrl("/api/auth/login")
                        .successHandler((req, res, a) -> res.setStatus(HttpStatus.NO_CONTENT.value()))
                        .failureHandler((req, res, e) -> res.sendError(HttpStatus.UNAUTHORIZED.value())))
                .logout(logout -> logout
                        .logoutUrl("/api/auth/logout")
                        .logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler()))
                .exceptionHandling(ex -> ex.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)));
        return http.build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    @Bean
    UserDetailsService userDetailsService(MemberRepository members,
                                         @Value("${athar.demo-helper.enabled:false}") boolean demoHelperEnabled) {
        return email -> members.findByEmailIgnoreCase(email)
                .filter(m -> demoHelperEnabled || m.getRole() != Member.Role.STAFF
                        || !"staff@athar.cx.sa".equalsIgnoreCase(m.getEmail()))
                .map(m -> User.withUsername(m.getEmail())
                        .password(m.getPasswordHash())
                        .roles(m.getRole().name())
                        .disabled(m.getStatus() == Member.Status.SUSPENDED
                                || m.getStatus() == Member.Status.REJECTED)
                        .build())
                .orElseThrow(() -> new UsernameNotFoundException("Unknown user"));
    }
}
