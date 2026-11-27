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
    void draftCommandContainingBankOrInsights_doesNotShortCircuitToKpis() {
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
        assertThat(res.answer()).contains("OPENAI_API_KEY");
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
