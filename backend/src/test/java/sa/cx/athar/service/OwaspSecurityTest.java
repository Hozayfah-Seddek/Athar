package sa.cx.athar.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import sa.cx.athar.config.SecurityConfig;
import sa.cx.athar.controller.AdminController;
import sa.cx.athar.controller.ApiExceptionHandler;
import sa.cx.athar.controller.MemberController;
import sa.cx.athar.controller.PublicController;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.dto.TapChargeDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.CESEvaluationRepository;
import sa.cx.athar.repository.CxDomainRepository;
import sa.cx.athar.repository.MemberProfileRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.OrganizationRepository;
import sa.cx.athar.repository.PartnerOfferRepository;
import sa.cx.athar.repository.PaymentRepository;
import sa.cx.athar.repository.SupportTicketMessageRepository;
import sa.cx.athar.repository.SupportTicketRepository;

import java.lang.reflect.Field;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * OWASP Top 10 Security Guardrail Tests.
 * Verifies that the Athar backend adheres strictly to OWASP security principles.
 */
@WebMvcTest(controllers = {PublicController.class, MemberController.class, AdminController.class})
@Import({SecurityConfig.class, ApiExceptionHandler.class})
class OwaspSecurityTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private UserDetailsService userDetailsService;

    @MockitoBean
    private MemberRepository members;

    @MockitoBean
    private MemberProfileRepository profiles;

    @MockitoBean
    private ActivityAttendanceRepository attendance;

    @MockitoBean
    private CESEvaluationRepository cesEvaluations;

    @MockitoBean
    private MembershipTierRepository tiers;

    @MockitoBean
    private OrganizationRepository organizations;

    @MockitoBean
    private CxDomainRepository domains;

    @MockitoBean
    private PartnerOfferRepository offers;

    @MockitoBean
    private PaymentRepository payments;

    @MockitoBean
    private PaymentService paymentService;

    @MockitoBean
    private SupportTicketRepository tickets;

    @MockitoBean
    private SupportTicketMessageRepository ticketMessages;

    @MockitoBean
    private MembershipService membershipService;

    @MockitoBean
    private CesService cesService;

    @MockitoBean
    private KpiService kpiService;

    @MockitoBean
    private sa.cx.athar.repository.MemberServiceOfferingRepository memberServices;

    @MockitoBean
    private MemberServiceMarketplaceService marketplaceService;

    @MockitoBean
    private MentorshipService mentorshipService;

    @MockitoBean
    private NewsService newsService;

    @MockitoBean
    private sa.cx.athar.repository.ReferralRedemptionRepository referralRedemptions;

    @MockitoBean
    private PaymentWebhookService webhookService;

    // =========================================================================
    // OWASP A01:2021 — Broken Access Control (RBAC & IDOR)
    // =========================================================================
    @Nested
    @DisplayName("OWASP A01: Broken Access Control")
    class BrokenAccessControl {

        @Test
        void unauthenticatedAccessToMemberEndpoint_returns401() throws Exception {
            mvc.perform(get("/api/member/me"))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        void unauthenticatedAccessToAdminEndpoint_returns401() throws Exception {
            mvc.perform(get("/api/admin/kpis"))
                    .andExpect(status().isUnauthorized());
        }

        @Test
        @WithMockUser(username = "member@athar.sa", roles = "MEMBER")
        void memberRoleAccessToAdminEndpoint_returns403Forbidden() throws Exception {
            mvc.perform(get("/api/admin/kpis"))
                    .andExpect(status().isForbidden());
        }

        @Test
        @WithMockUser(username = "staff@athar.sa", roles = "STAFF")
        void staffRoleAccessToAdminEndpoint_allowed() throws Exception {
            when(kpiService.current()).thenReturn(new KpiSnapshotDTO(10L, 5L, 2L, 4.5, 100L, 0L, Instant.now()));
            mvc.perform(get("/api/admin/kpis"))
                    .andExpect(status().isOk());
        }

        @Test
        @WithMockUser(username = "member@athar.sa", roles = "MEMBER")
        void memberEndpointScopesToPrincipal_noIdInUrlAllowed() throws Exception {
            Member m = new Member();
            m.setEmail("member@athar.sa");
            m.setRole(Member.Role.MEMBER);
            m.setStatus(Member.Status.ACTIVE);
            m.setTier(Fixtures.tier("TIER1", 0));
            when(members.findByEmailIgnoreCase("member@athar.sa")).thenReturn(Optional.of(m));

            mvc.perform(get("/api/member/me"))
                    .andExpect(status().isOk());
        }
    }

    // =========================================================================
    // OWASP A02:2021 — Cryptographic Failures & Timing Attacks
    // =========================================================================
    @Nested
    @DisplayName("OWASP A02: Cryptographic Failures")
    class CryptographicFailures {

        @Test
        void passwordsAreHashedWithStrongDelegatingEncoder() {
            String rawPassword = "P@ssword123Secure!";
            String encoded = passwordEncoder.encode(rawPassword);

            assertThat(encoded)
                    .isNotEqualTo(rawPassword)
                    .startsWith("{bcrypt}");
            assertThat(passwordEncoder.matches(rawPassword, encoded)).isTrue();
            assertThat(passwordEncoder.matches("WrongPassword", encoded)).isFalse();
        }

        @Test
        void tapWebhookSignature_usesConstantTimeComparisonAndRejectsTamperedPayload() {
            String key = "sk_test_1234567890abcdef";
            TapChargeDTO original = Fixtures.charge("chg_123", "150.00", "SAR", "CAPTURED");

            String validSignature = TapSignature.sign(original, key);
            assertThat(TapSignature.verify(original, key, validSignature)).isTrue();

            // Tamper status
            TapChargeDTO tamperedStatus = Fixtures.charge("chg_123", "150.00", "SAR", "FAILED");
            assertThat(TapSignature.verify(tamperedStatus, key, validSignature)).isFalse();

            // Tamper amount
            TapChargeDTO tamperedAmount = Fixtures.charge("chg_123", "1.00", "SAR", "CAPTURED");
            assertThat(TapSignature.verify(tamperedAmount, key, validSignature)).isFalse();

            // Tampered signature string
            assertThat(TapSignature.verify(original, key, "deadbeef1234")).isFalse();
            assertThat(TapSignature.verify(original, key, null)).isFalse();
            assertThat(TapSignature.verify(original, key, "")).isFalse();
        }
    }

    // =========================================================================
    // OWASP A03:2021 — Injection (Header, CRLF, Path, SQLi chars)
    // =========================================================================
    @Nested
    @DisplayName("OWASP A03: Injection Flaws")
    class InjectionFlaws {

        @Test
        void chargeIdValidator_rejectsHeaderInjectionAndPathTraversal() {
            List<String> injectionPayloads = List.of(
                    "chg_123\r\nInjected-Header: evil",
                    "chg_123\nSet-Cookie: stolen=1",
                    "chg_123/../../etc/passwd",
                    "chg_123'; DROP TABLE payments; --",
                    "chg_123<script>alert(1)</script>",
                    "",
                    "   ",
                    "not_a_charge_prefix"
            );

            for (String payload : injectionPayloads) {
                assertThatThrownBy(() -> TapClient.validateChargeId(payload))
                        .isInstanceOf(IllegalArgumentException.class);
            }
        }
    }

    // =========================================================================
    // OWASP A04:2021 — Insecure Design & Payment State Tampering
    // =========================================================================
    @Nested
    @DisplayName("OWASP A04: Insecure Design & State Tampering")
    class InsecureDesign {

        @Test
        void paymentEntity_cannotBeCreatedWithZeroOrNegativeAmount() {
            Member m = new Member();
            assertThatThrownBy(() -> Payment.create(m, Payment.Purpose.JOIN, 0, "ref"))
                    .isInstanceOf(IllegalArgumentException.class);
            assertThatThrownBy(() -> Payment.create(m, Payment.Purpose.JOIN, -500, "ref"))
                    .isInstanceOf(IllegalArgumentException.class);
        }

        @Test
        void paymentEntity_cannotAttachSecondChargeId() {
            Payment p = Payment.create(new Member(), Payment.Purpose.JOIN, 15000, "ref-1");
            p.attachCharge("chg_1");
            assertThatThrownBy(() -> p.attachCharge("chg_2"))
                    .isInstanceOf(IllegalStateException.class);
        }
    }

    // =========================================================================
    // OWASP A05:2021 — Security Misconfiguration (CSRF Protection)
    // =========================================================================
    @Nested
    @DisplayName("OWASP A05: Security Misconfiguration (CSRF)")
    class SecurityMisconfiguration {

        @Test
        @WithMockUser(username = "member@athar.sa", roles = "MEMBER")
        void mutatingEndpointWithoutCsrf_returns403Forbidden() throws Exception {
            Member m = new Member();
            m.setId(Fixtures.id(1));
            m.setEmail("member@athar.sa");
            when(members.findByEmailIgnoreCase("member@athar.sa")).thenReturn(Optional.of(m));

            mvc.perform(post("/api/member/renew"))
                    .andExpect(status().isForbidden());
        }

        @Test
        @WithMockUser(username = "member@athar.sa", roles = "MEMBER")
        void mutatingEndpointWithValidCsrf_isAllowedThrough() throws Exception {
            Member m = new Member();
            UUID id = Fixtures.id(1);
            m.setId(id);
            m.setEmail("member@athar.sa");
            when(members.findByEmailIgnoreCase("member@athar.sa")).thenReturn(Optional.of(m));
            when(membershipService.startRenewal(id))
                    .thenReturn(new PaymentCheckoutDTO("https://checkout.tap.company/123", "chg_123", "pay_123"));

            mvc.perform(post("/api/member/renew").with(csrf()))
                    .andExpect(status().isOk());
        }

        @Test
        void webhookEndpoint_isCsrfExemptForTapServerCallbacks() throws Exception {
            mvc.perform(post("/api/public/webhooks/payments")
                            .contentType(MediaType.APPLICATION_JSON)
                            .header("hashstring", "valid_hash")
                            .content("{\"id\":\"chg_1\"}"))
                    .andExpect(status().isNoContent());

            verify(webhookService).handleWebhook("{\"id\":\"chg_1\"}", "valid_hash");
        }
    }

    // =========================================================================
    // OWASP A07:2021 — Identification and Authentication Failures
    // =========================================================================
    @Nested
    @DisplayName("OWASP A07: Authentication Failures")
    class AuthenticationFailures {

        @Test
        void suspendedMember_isMarkedDisabledInUserDetails() {
            Member suspended = new Member();
            suspended.setEmail("suspended@athar.sa");
            suspended.setPasswordHash(passwordEncoder.encode("secret"));
            suspended.setRole(Member.Role.MEMBER);
            suspended.setStatus(Member.Status.SUSPENDED);
            when(members.findByEmailIgnoreCase("suspended@athar.sa")).thenReturn(Optional.of(suspended));

            UserDetails user = userDetailsService.loadUserByUsername("suspended@athar.sa");
            assertThat(user.isEnabled()).isFalse();
        }

        @Test
        void activeMember_isMarkedEnabledInUserDetails() {
            Member active = new Member();
            active.setEmail("active@athar.sa");
            active.setPasswordHash(passwordEncoder.encode("secret"));
            active.setRole(Member.Role.MEMBER);
            active.setStatus(Member.Status.ACTIVE);
            when(members.findByEmailIgnoreCase("active@athar.sa")).thenReturn(Optional.of(active));

            UserDetails user = userDetailsService.loadUserByUsername("active@athar.sa");
            assertThat(user.isEnabled()).isTrue();
        }
    }

    // =========================================================================
    // OWASP A09:2021 — Security Logging and Sensitive Data Exposure (Zero-PII / Zero-PAN)
    // =========================================================================
    @Nested
    @DisplayName("OWASP A09: Sensitive Data Exposure & Zero-Cardholder Data")
    class SensitiveDataExposure {

        @Test
        void paymentEntity_andDtos_containZeroCardholderDataFields() {
            List<Class<?>> paymentClasses = List.of(Payment.class, PaymentCheckoutDTO.class, TapChargeDTO.class);
            List<String> prohibitedPatterns = List.of(
                    "card", "pan", "cvv", "cvc", "expiry", "cardnumber", "token", "password"
            );

            for (Class<?> clazz : paymentClasses) {
                for (Field field : clazz.getDeclaredFields()) {
                    String name = field.getName().toLowerCase(Locale.ROOT);
                    for (String prohibited : prohibitedPatterns) {
                        assertThat(name)
                                .as("Class %s should not contain cardholder or sensitive field %s", clazz.getSimpleName(), name)
                                .doesNotContain(prohibited);
                    }
                }
            }
        }

        @Test
        void paymentGatewayException_neverExposesApiKeysOrPiiInMessage() {
            String base = "https://api.tap.company/v2";
            sa.cx.athar.config.TapProperties props = new sa.cx.athar.config.TapProperties(
                    false, "sk_test_SECRET_KEY", base, "https://athar.example", "src_all");
            org.springframework.web.client.RestClient.Builder builder = org.springframework.web.client.RestClient.builder().baseUrl(base);
            org.springframework.test.web.client.MockRestServiceServer server = org.springframework.test.web.client.MockRestServiceServer.bindTo(builder).build();
            TapClient client = new TapClient(builder.build(), props);

            server.expect(org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo(base + "/charges"))
                    .andRespond(org.springframework.test.web.client.response.MockRestResponseCreators
                            .withStatus(org.springframework.http.HttpStatus.BAD_REQUEST)
                            .contentType(MediaType.APPLICATION_JSON)
                            .body("{\"errors\":[{\"code\":\"1101\",\"description\":\"sk_test_SECRET_KEY leaked@example.com 0512345678\"}]}"));

            Member m = new Member();
            m.setId(Fixtures.id(1));
            m.setMembershipNumber("ATH-00000001");
            m.setEmail("member@example.com");
            m.setFullNameEn("Member");
            sa.cx.athar.model.MembershipTier tier = new sa.cx.athar.model.MembershipTier();
            tier.setCode("GOLD");
            tier.setAnnualFeeHalalas(10000);
            m.setTier(tier);
            Payment p = Payment.create(m, Payment.Purpose.JOIN, 10000, "ref-test");

            assertThatThrownBy(() -> client.createCharge(p, m))
                    .isInstanceOf(PaymentGatewayException.class)
                    .satisfies(ex -> {
                        assertThat(ex.getMessage())
                                .doesNotContain("sk_")
                                .doesNotContain("@")
                                .doesNotContain("05");
                    });
        }
    }
}
