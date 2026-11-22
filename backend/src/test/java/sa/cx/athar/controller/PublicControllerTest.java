package sa.cx.athar.controller;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import sa.cx.athar.config.SecurityConfig;
import sa.cx.athar.dto.CESScoreDTO;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.service.CesService;
import sa.cx.athar.service.MembershipService;
import sa.cx.athar.service.PaymentWebhookService;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PublicController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
class PublicControllerTest {

    private static final String VALID_ONBOARDING_JSON = """
            {
              "fullNameAr": "سارة العتيبي",
              "fullNameEn": "Sara Al-Otaibi",
              "email": "sara@athar.cx.sa",
              "phone": "0512345678",
              "password": "StrongPassword123",
              "tierCode": "AMBASSADOR"
            }
            """;

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private MembershipTierRepository tiers;
    @MockitoBean
    private MembershipService membership;
    @MockitoBean
    private CesService ces;
    @MockitoBean
    private PaymentWebhookService webhooks;
    @MockitoBean
    private MemberRepository members;

    @Test
    void tiers_returnsPublishedPublicTiersWithoutAuth() throws Exception {
        MembershipTier tier = new MembershipTier();
        tier.setId(1L);
        tier.setCode("AMBASSADOR");
        tier.setNameAr("سفير");
        tier.setNameEn("Ambassador");
        tier.setAnnualFeeHalalas(30_000);
        tier.setBenefitsAr("وصول كامل للمؤتمرات");
        tier.setStatus(MembershipTier.Status.PUBLISHED);
        tier.setVisibility(MembershipTier.Visibility.PUBLIC);

        when(tiers.findByStatusAndVisibilityOrderByAnnualFeeHalalas(
                MembershipTier.Status.PUBLISHED, MembershipTier.Visibility.PUBLIC))
                .thenReturn(List.of(tier));

        mvc.perform(get("/api/public/tiers"))
                .andExpect(status().isOk());

        verify(tiers).findByStatusAndVisibilityOrderByAnnualFeeHalalas(
                MembershipTier.Status.PUBLISHED, MembershipTier.Visibility.PUBLIC);
    }

    @Test
    void onboard_validRequestWithCsrf_returns201AndResult() throws Exception {
        when(membership.onboard(any(OnboardingDTO.class)))
                .thenReturn(new OnboardingDTO.Result(
                        "ATH-00001001", "PENDING_PAYMENT", "pay_ref_1", "https://checkout.tap.company/1"));

        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_ONBOARDING_JSON))
                .andExpect(status().isCreated());

        ArgumentCaptor<OnboardingDTO> captor = ArgumentCaptor.forClass(OnboardingDTO.class);
        verify(membership).onboard(captor.capture());
        OnboardingDTO dto = captor.getValue();
        assertThat(dto.fullNameAr()).isEqualTo("سارة العتيبي");
        assertThat(dto.email()).isEqualTo("sara@athar.cx.sa");
        assertThat(dto.tierCode()).isEqualTo("AMBASSADOR");
    }

    @Test
    void onboard_acceptsBothSaudiPhoneFormatsWithSeparateEmails() throws Exception {
        when(membership.onboard(any(OnboardingDTO.class)))
                .thenReturn(new OnboardingDTO.Result("ATH-00001002", "ACTIVE", "pay_ref_local", null))
                .thenReturn(new OnboardingDTO.Result("ATH-00001003", "ACTIVE", "pay_ref_intl", null));

        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullNameAr": "أحمد الحربي",
                                  "email": "local-phone@athar.cx.sa",
                                  "phone": "0512345678",
                                  "password": "StrongPassword123",
                                  "tierCode": "AFFILIATE"
                                }
                                """))
                .andExpect(status().isCreated());

        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullNameAr": "محمد القحطاني",
                                  "email": "intl-phone@athar.cx.sa",
                                  "phone": "+966512345678",
                                  "password": "StrongPassword123",
                                  "tierCode": "AFFILIATE"
                                }
                                """))
                .andExpect(status().isCreated());

        ArgumentCaptor<OnboardingDTO> captor = ArgumentCaptor.forClass(OnboardingDTO.class);
        verify(membership, org.mockito.Mockito.times(2)).onboard(captor.capture());
        List<OnboardingDTO> calls = captor.getAllValues();
        assertThat(calls.get(0).email()).isEqualTo("local-phone@athar.cx.sa");
        assertThat(calls.get(0).phone()).isEqualTo("0512345678");
        assertThat(calls.get(1).email()).isEqualTo("intl-phone@athar.cx.sa");
        assertThat(calls.get(1).phone()).isEqualTo("+966512345678");
    }

    @Test
    void onboard_invalidPayload_returns400() throws Exception {
        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullNameAr": " ",
                                  "email": "not-an-email",
                                  "phone": "123",
                                  "password": "short",
                                  "tierCode": ""
                                }
                                """))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(membership);
    }

    @Test
    void onboard_missingCsrf_returns403() throws Exception {
        mvc.perform(post("/api/public/onboarding")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_ONBOARDING_JSON))
                .andExpect(status().isForbidden());

        verifyNoInteractions(membership);
    }

    @Test
    void onboard_duplicateOrConflict_returns409() throws Exception {
        when(membership.onboard(any(OnboardingDTO.class)))
                .thenThrow(new IllegalStateException("Email already registered"));

        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_ONBOARDING_JSON))
                .andExpect(status().isConflict());
    }

    @Test
    void onboard_unknownTier_returns400() throws Exception {
        when(membership.onboard(any(OnboardingDTO.class)))
                .thenThrow(new IllegalArgumentException("Unknown tier"));

        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_ONBOARDING_JSON))
                .andExpect(status().isBadRequest());
    }

    @Test
    void anonymousCes_validRequestWithCsrf_returns204AndPassesNullMemberId() throws Exception {
        mvc.perform(post("/api/public/ces")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "touchpoint": "ONBOARDING",
                                  "score": 7,
                                  "comment": "سهل"
                                }
                                """))
                .andExpect(status().isNoContent());

        verify(ces).submit(isNull(), eq(new CESScoreDTO("ONBOARDING", 7, "سهل")));
    }

    @Test
    void anonymousCes_scoreOutOfRange_returns400() throws Exception {
        mvc.perform(post("/api/public/ces")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "touchpoint": "ONBOARDING",
                                  "score": 8,
                                  "comment": "غير صالح"
                                }
                                """))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(ces);
    }
}
