package sa.cx.athar.ai.tools;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClient;
import sa.cx.athar.ai.config.ModelClientProperties;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.model.Payment;
import sa.cx.athar.model.SupportTicket.Department;
import sa.cx.athar.repository.PaymentRepository;
import sa.cx.athar.service.KpiService;
import sa.cx.athar.service.MembershipService;

import java.time.Instant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class StaffDraftMembershipSkillTest {

    @Test
    void draftCommandContainingBankOrInsights_doesNotShortCircuitToKpis_andPrefillsForm() {
        MembershipService membership = mock(MembershipService.class);
        ChatClient chatClient = mock(ChatClient.class);
        ModelClientProperties props = new ModelClientProperties(true, 0.7, null, null);
        KpiService kpis = mock(KpiService.class);
        PaymentRepository payments = mock(PaymentRepository.class);
        StaffDraftMembershipSkill skill = new StaffDraftMembershipSkill(membership, chatClient, props, kpis, payments);

        ChatResponseDTO res = skill.execute(
                new IntentClassificationDTO(
                        Intent.STAFF_COMMAND,
                        Department.MEMBERSHIP,
                        "create tier BANK_PARTNER \"شريك بنك\" \"Insights Bank Partner\" 5000"),
                null);

        verifyNoInteractions(kpis);
        assertThat(res.autoRedirect()).isTrue();
        assertThat(res.redirectPath()).startsWith("/admin/tiers?create=1");
        assertThat(res.redirectPath()).contains("code=BANK_PARTNER");
        assertThat(res.redirectPath()).contains("feeSar=5000");
    }

    @Test
    void naturalLanguageNewMembership_extractsFullAndPartialFieldsIntoCreateTierUrl() {
        MembershipService membership = mock(MembershipService.class);
        ChatClient chatClient = mock(ChatClient.class);
        ModelClientProperties props = new ModelClientProperties(true, 0.7, null, null);
        StaffDraftMembershipSkill skill = new StaffDraftMembershipSkill(membership, chatClient, props);

        ChatResponseDTO enFull = skill.execute(
                new IntentClassificationDTO(
                        Intent.STAFF_COMMAND,
                        Department.MEMBERSHIP,
                        "make a new membership, called Executive VIP priced 1200 for companies 24 months"),
                null);
        assertThat(enFull.autoRedirect()).isTrue();
        assertThat(enFull.redirectPath())
                .contains("create=1")
                .contains("code=EXECUTIVE_VIP")
                .contains("nameEn=Executive%20VIP")
                .contains("feeSar=1200")
                .contains("durationMonths=24")
                .contains("audience=COMPANY");

        ChatResponseDTO arPartial = skill.execute(
                new IntentClassificationDTO(
                        Intent.STAFF_COMMAND,
                        Department.MEMBERSHIP,
                        "أنشئ فئة جديدة اسمها طلابية"),
                null);
        assertThat(arPartial.autoRedirect()).isTrue();
        assertThat(arPartial.redirectPath()).contains("create=1").contains("nameAr=");
        assertThat(arPartial.redirectPath()).doesNotContain("feeSar=");

        ChatResponseDTO emptyAsk = skill.execute(
                new IntentClassificationDTO(Intent.STAFF_COMMAND, Department.MEMBERSHIP, "make a new membership"),
                null);
        assertThat(emptyAsk.autoRedirect()).isTrue();
        assertThat(emptyAsk.redirectPath()).isEqualTo("/admin/tiers?create=1");
    }

    @Test
    void regression_encodingDurationNamesWithYearsAndOutOfRangeNumbers() {
        MembershipService membership = mock(MembershipService.class);
        ChatClient chatClient = mock(ChatClient.class);
        ModelClientProperties props = new ModelClientProperties(true, 0.7, null, null);
        StaffDraftMembershipSkill skill = new StaffDraftMembershipSkill(membership, chatClient, props);

        // Literal '+' must be encoded as %2B (not raw '+' decoded by Angular as space)
        ChatResponseDTO plusName = skill.execute(
                new IntentClassificationDTO(
                        Intent.STAFF_COMMAND,
                        Department.MEMBERSHIP,
                        "make a new membership called VIP+ priced 500"),
                null);
        assertThat(plusName.redirectPath()).contains("nameEn=VIP%2B").contains("feeSar=500");

        // Quoted command with duration must NOT capture "24" as fee, and preserves separate fee
        ChatResponseDTO durationOnly = skill.execute(
                new IntentClassificationDTO(
                        Intent.STAFF_COMMAND,
                        Department.MEMBERSHIP,
                        "create tier VIP \"ذهبية\" \"Gold\" 24 months"),
                null);
        assertThat(durationOnly.redirectPath()).contains("durationMonths=24").doesNotContain("feeSar=");

        ChatResponseDTO durationAndFee = skill.execute(
                new IntentClassificationDTO(
                        Intent.STAFF_COMMAND,
                        Department.MEMBERSHIP,
                        "create tier VIP \"ذهبية\" \"Gold\" 24 months priced 500"),
                null);
        assertThat(durationAndFee.redirectPath()).contains("durationMonths=24").contains("feeSar=500");

        // Decimal fee in quoted command receives HALF_UP rounding
        ChatResponseDTO decimalFee = skill.execute(
                new IntentClassificationDTO(
                        Intent.STAFF_COMMAND,
                        Department.MEMBERSHIP,
                        "create tier VIP \"ذهبية\" \"Gold\" 99.50"),
                null);
        assertThat(decimalFee.redirectPath()).contains("feeSar=100");

        // Names with years such as "Executive 2026" must be preserved
        ChatResponseDTO yearName = skill.execute(
                new IntentClassificationDTO(
                        Intent.STAFF_COMMAND,
                        Department.MEMBERSHIP,
                        "make a new membership, called Executive 2026 priced 1200"),
                null);
        assertThat(yearName.redirectPath()).contains("nameEn=Executive%202026").contains("feeSar=1200");

        // Out-of-range fee/duration must not throw and should omit only invalid numeric fields
        ChatResponseDTO overflow = skill.execute(
                new IntentClassificationDTO(
                        Intent.STAFF_COMMAND,
                        Department.MEMBERSHIP,
                        "create tier VIP \"ذهبية\" \"Gold\" 999999999999 999999999999 months"),
                null);
        assertThat(overflow.redirectPath())
                .contains("code=VIP")
                .contains("nameEn=Gold")
                .doesNotContain("feeSar=")
                .doesNotContain("durationMonths=");
    }

    @Test
    void executiveSummaryQuery_returnsKpisInMockMode() {
        MembershipService membership = mock(MembershipService.class);
        ChatClient chatClient = mock(ChatClient.class);
        ModelClientProperties props = new ModelClientProperties(true, 0.7, null, null);
        KpiService kpis = mock(KpiService.class);
        PaymentRepository payments = mock(PaymentRepository.class);
        when(kpis.current()).thenReturn(new KpiSnapshotDTO(42, 3, 2, 6.5, 10, 1, Instant.now()));
        when(payments.countByPaymentMethodAndStatus(Payment.PaymentMethod.BANK_TRANSFER, Payment.Status.INITIATED))
                .thenReturn(4L);

        StaffDraftMembershipSkill skill = new StaffDraftMembershipSkill(membership, chatClient, props, kpis, payments);
        ChatResponseDTO res = skill.execute(
                new IntentClassificationDTO(Intent.STAFF_COMMAND, Department.MEMBERSHIP, "Show executive summary"),
                null);

        assertThat(res.answer()).contains("42").contains("4");
        assertThat(res.answer()).doesNotContain("OPENAI_API_KEY");
    }
}
