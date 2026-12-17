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
import sa.cx.athar.dto.DirectoryEntryDTO;
import sa.cx.athar.dto.OnboardingDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.repository.CxDomainRepository;
import sa.cx.athar.repository.MemberProfileRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MemberServiceOfferingRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.OrganizationRepository;
import sa.cx.athar.service.CesService;
import sa.cx.athar.service.MembershipService;
import sa.cx.athar.service.MentorshipService;
import sa.cx.athar.service.NewsService;
import sa.cx.athar.service.PaymentWebhookService;

import java.util.List;
import java.util.UUID;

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
              "firstNameAr": "سارة",
              "lastNameAr": "العتيبي",
              "firstNameEn": "Sara",
              "lastNameEn": "Al-Otaibi",
              "nationalId": "1012345672",
              "phone": "0512345678",
              "birthDate": "1994-05-20",
              "gender": "FEMALE",
              "email": "sara@athar.cx.sa",
              "password": "StrongPassword123!",
              "agreedPrivacy": true,
              "agreedTerms": true,
              "newsletterOptIn": false,
              "accountType": "INDIVIDUAL",
              "tierCode": "AMBASSADOR"
            }
            """;

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private MembershipTierRepository tiers;
    @MockitoBean
    private MemberProfileRepository profiles;
    @MockitoBean
    private OrganizationRepository organizations;
    @MockitoBean
    private CxDomainRepository domains;
    @MockitoBean
    private MembershipService membership;
    @MockitoBean
    private CesService ces;
    @MockitoBean
    private PaymentWebhookService webhooks;
    @MockitoBean
    private MemberRepository members;
    @MockitoBean
    private MemberServiceOfferingRepository services;
    @MockitoBean
    private MentorshipService mentorshipService;
    @MockitoBean
    private NewsService newsService;

    @Test
    void tiers_returnsPublishedPublicTiersWithoutAuth() throws Exception {
        MembershipTier tier = new MembershipTier();
        tier.setId(UUID.fromString("00000000-0000-0000-0000-000000000001"));
        tier.setCode("AMBASSADOR");
        tier.setNameAr("سفير");
        tier.setNameEn("Ambassador");
        tier.setAnnualFeeHalalas(75_000);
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
        assertThat(dto.resolvedFullNameAr()).isEqualTo("سارة العتيبي");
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
                                  "firstNameAr": "أحمد",
                                  "lastNameAr": "الحربي",
                                  "nationalId": "1012345672",
                                  "email": "local-phone@athar.cx.sa",
                                  "phone": "0512345678",
                                  "birthDate": "1992-03-10",
                                  "password": "StrongPassword123!",
                                  "agreedPrivacy": true,
                                  "agreedTerms": true,
                                  "tierCode": "AFFILIATE"
                                }
                                """))
                .andExpect(status().isCreated());

        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "firstNameAr": "محمد",
                                  "lastNameAr": "القحطاني",
                                  "nationalId": "1012345680",
                                  "email": "intl-phone@athar.cx.sa",
                                  "phone": "+966512345678",
                                  "birthDate": "1990-08-01",
                                  "password": "StrongPassword123!",
                                  "agreedPrivacy": true,
                                  "agreedTerms": true,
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
                                  "firstNameAr": " ",
                                  "lastNameAr": " ",
                                  "nationalId": "bad",
                                  "email": "not-an-email",
                                  "phone": "123",
                                  "birthDate": "2099-01-01",
                                  "password": "weak",
                                  "agreedPrivacy": false,
                                  "agreedTerms": false,
                                  "tierCode": ""
                                }
                                """))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(membership);
    }

    @Test
    void onboard_validatesSaudiNationalIdPrefixAndChecksum() throws Exception {
        when(membership.onboard(any(OnboardingDTO.class)))
                .thenReturn(new OnboardingDTO.Result("ATH-00001009", "ACTIVE", "pay_ref_id", null));

        for (String validId : List.of("2541369878", "5000000009", "7000000005", "8000000003")) {
            mvc.perform(post("/api/public/onboarding")
                            .with(csrf())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(VALID_ONBOARDING_JSON.replace("1012345672", validId)))
                    .andExpect(status().isCreated());
        }

        for (String invalidId : List.of("6000000007", "9000000001", "2541369879")) {
            mvc.perform(post("/api/public/onboarding")
                            .with(csrf())
                            .contentType(MediaType.APPLICATION_JSON)
                            .content(VALID_ONBOARDING_JSON.replace("1012345672", invalidId)))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    void onboard_weakPasswordMissingSymbolOrUncheckedConsent_returns400() throws Exception {
        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_ONBOARDING_JSON.replace("StrongPassword123!", "StrongPassword123")))
                .andExpect(status().isBadRequest());

        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_ONBOARDING_JSON.replace("\"agreedPrivacy\": true", "\"agreedPrivacy\": false")))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(membership);
    }

    @Test
    void onboard_companyMissingOrIncompleteDetails_returns400_andValidCompanyReturns201() throws Exception {
        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_ONBOARDING_JSON.replace("\"INDIVIDUAL\"", "\"COMPANY\"")))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(membership);

        when(membership.onboard(any(OnboardingDTO.class)))
                .thenReturn(new OnboardingDTO.Result("ATH-00002001", "PENDING_PAYMENT", "pay_ref_co", null));

        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "firstNameAr": "نورة",
                                  "lastNameAr": "السبيعي",
                                  "nationalId": "1012345698",
                                  "phone": "0512345678",
                                  "birthDate": "1991-02-14",
                                  "email": "noura@company.sa",
                                  "password": "StrongPassword123!",
                                  "agreedPrivacy": true,
                                  "agreedTerms": true,
                                  "accountType": "COMPANY",
                                  "company": {
                                    "companyName": "شركة الريادة",
                                    "unifiedNumber": "7001234567",
                                    "representativeName": "نورة السبيعي",
                                    "representativeMobile": "0559876543"
                                  },
                                  "tierCode": "SUPPORTER"
                                }
                                """))
                .andExpect(status().isCreated());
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

    @Test
    void directory_returnsPublicOptedInEntriesWithoutPii() throws Exception {
        when(profiles.findPublicDirectory(eq(Member.Role.MEMBER), any()))
                .thenReturn(List.of(new DirectoryEntryDTO(
                        "سارة العتيبي", "Sara Al-Otaibi", "سفير",
                        "مستشارة تجربة العميل", List.of("رحلة العميل", "قياس الرضا"), true)));

        String body = mvc.perform(get("/api/public/directory"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(body).contains("سارة العتيبي");
        assertThat(body).contains("رحلة العميل");
        assertThat(body).doesNotContain("email");
        assertThat(body).doesNotContain("phone");
        assertThat(body).doesNotContain("membershipNumber");
        assertThat(body).doesNotContain("nationalId");
    }

    @Test
    void domains_andOrganizations_returnPublicListsWithoutPii() throws Exception {
        sa.cx.athar.model.CxDomain d = new sa.cx.athar.model.CxDomain();
        d.setId(UUID.randomUUID());
        d.setNameAr("تصميم الرحلات");
        d.setNameEn("Journey Design");
        d.setCategory("تجربة العميل");
        d.setActive(true);
        d.setSortOrder(1);
        when(domains.findByActiveTrueOrderBySortOrderAscNameArAsc()).thenReturn(List.of(d));

        mvc.perform(get("/api/public/domains"))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$[0].nameAr").value("تصميم الرحلات"));

        when(organizations.findPublicOrganizations(eq(Member.Role.MEMBER), any()))
                .thenReturn(List.of(new sa.cx.athar.dto.OrgDirectoryEntryDTO(
                        UUID.randomUUID(), "شركة الريادة", "GOLD_ORG", "المنشآت الذهبية",
                        "شركة استشارية", "https://riyadah-cx.sa", "لوحة CES")));

        String orgBody = mvc.perform(get("/api/public/organizations"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();

        assertThat(orgBody).contains("شركة الريادة").contains("GOLD_ORG");
        assertThat(orgBody).doesNotContain("representativeMobile");
    }

    @Test
    void services_mentors_andNews_returnPublicDataWithoutPii() throws Exception {
        MembershipTier tier = new MembershipTier();
        tier.setNameAr("سفير");
        Member provider = new Member();
        provider.setFullNameAr("سارة العتيبي");
        provider.setFullNameEn("Sara Al-Otaibi");
        provider.setTier(tier);
        sa.cx.athar.model.MemberServiceOffering svc = new sa.cx.athar.model.MemberServiceOffering();
        svc.setId(UUID.randomUUID());
        svc.setProvider(provider);
        svc.setTitle("استشارة تجربة العميل");
        svc.setDescription("مراجعة رحلات المستفيدين");
        svc.setServiceType(sa.cx.athar.model.MemberServiceOffering.ServiceType.PAID);
        svc.setActive(true);
        when(services.findByActiveTrueAndServiceTypeAndProviderStatusInOrderByCreatedAtDesc(
                eq(sa.cx.athar.model.MemberServiceOffering.ServiceType.PAID), any()))
                .thenReturn(List.of(svc));

        String svcBody = mvc.perform(get("/api/public/services").param("serviceType", "PAID"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(svcBody).contains("استشارة تجربة العميل").contains("سارة العتيبي");
        assertThat(svcBody).doesNotContain("email").doesNotContain("phone").doesNotContain("membershipNumber");

        when(mentorshipService.listPublicMentors()).thenReturn(List.of(
                new sa.cx.athar.dto.MentorDTO(UUID.randomUUID(), "نورة الشهري", "Noura", "سفير", "خبيرة قياس الجهد", List.of("CES"))));
        mvc.perform(get("/api/public/mentors"))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$[0].fullNameAr").value("نورة الشهري"));

        sa.cx.athar.dto.NewsArticleDTO article = new sa.cx.athar.dto.NewsArticleDTO(
                UUID.randomUUID(), "cxa-summit-2026", "انطلاق ملتقى تجربة العميل",
                "ملخص الملتقى", "تفاصيل الملتقى", "فعاليات", true, java.time.Instant.now(), "فريق التحرير", java.time.Instant.now());
        when(newsService.listPublished()).thenReturn(List.of(article));
        when(newsService.getPublishedBySlug("cxa-summit-2026")).thenReturn(article);
        when(newsService.getPublishedBySlug("draft-only")).thenThrow(new java.util.NoSuchElementException("Article not found"));

        mvc.perform(get("/api/public/news"))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$[0].slug").value("cxa-summit-2026"));

        mvc.perform(get("/api/public/news/cxa-summit-2026"))
                .andExpect(status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.titleAr").value("انطلاق ملتقى تجربة العميل"));

        mvc.perform(get("/api/public/news/draft-only"))
                .andExpect(status().isNotFound());
    }

    @Test
    void onboarding_forwardsOptionalReferralCode() throws Exception {
        when(membership.onboard(any())).thenReturn(new OnboardingDTO.Result("ATH-00001099", "ACTIVE", "ref_1", null));

        String jsonWithRef = VALID_ONBOARDING_JSON.replace(
                "\"tierCode\": \"AMBASSADOR\"",
                "\"tierCode\": \"AMBASSADOR\",\n              \"linkedinUrl\": \"https://www.linkedin.com/in/sara\",\n              \"referralCode\": \"REF-ABC123\"");

        mvc.perform(post("/api/public/onboarding")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(jsonWithRef))
                .andExpect(status().isCreated());

        ArgumentCaptor<OnboardingDTO> captor = ArgumentCaptor.forClass(OnboardingDTO.class);
        verify(membership).onboard(captor.capture());
        assertThat(captor.getValue().referralCode()).isEqualTo("REF-ABC123");
    }
}
