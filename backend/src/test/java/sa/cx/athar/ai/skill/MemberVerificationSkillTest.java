package sa.cx.athar.ai.skill;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.TestingAuthenticationToken;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.ai.tools.MemberVerificationTool;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.model.SupportTicket.Department;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.SupportTicketRepository;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MemberVerificationSkillTest {

    @Mock
    private MemberVerificationTool tool;

    @InjectMocks
    private MemberVerificationSkill skill;

    @Test
    void execute_shouldRequestCorrectFormat_whenNoMembershipNumberFound() {
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, "تحقق من العضوية");

        ChatResponseDTO response = skill.execute(dto, null);

        assertThat(response.answer()).contains("ATH-########");
    }

    @Test
    void execute_shouldReturnMemberDetails_whenFound() {
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, "تحقق من ATH-00001001");

        when(tool.verifyMembership("ATH-00001001")).thenReturn(
                new MemberVerificationTool.Verification(true, "ATH-00001001", "سفير", "ACTIVE", LocalDate.of(2027, 1, 1))
        );

        ChatResponseDTO response = skill.execute(dto, null);

        assertThat(response.answer()).contains("سفير").contains("ACTIVE").contains("2027-01-01");
    }

    @Test
    void execute_shouldReturnNotFound_whenNotFound() {
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, "تحقق من ATH-99999999");

        when(tool.verifyMembership("ATH-99999999")).thenReturn(
                new MemberVerificationTool.Verification(false, "ATH-99999999", null, null, null)
        );

        ChatResponseDTO response = skill.execute(dto, null);

        assertThat(response.answer()).contains("لا توجد عضوية بالرقم ATH-99999999");
        assertThat(response.agentRole()).isEqualTo(MemberVerificationSkill.AGENT_ROLE);
    }

    @Test
    void execute_shouldUseExpiredPath_whenExpiredLessThanOneDayAgo() {
        MemberRepository members = mock(MemberRepository.class);
        MemberVerificationSkill wiredSkill = new MemberVerificationSkill(tool, members, null, null);
        Member m = new Member();
        m.setMembershipNumber("ATH-00001050");
        m.setStatus(Member.Status.ACTIVE);
        MembershipTier tier = new MembershipTier();
        tier.setCode("AMBASSADOR");
        tier.setNameAr("سفير");
        tier.setNameEn("Ambassador");
        m.setTier(tier);
        m.setExpiresAt(Instant.now().minusSeconds(300));
        when(members.findByEmailIgnoreCase("member@cxa.sa")).thenReturn(Optional.of(m));

        ChatResponseDTO response = wiredSkill.execute(
                new IntentClassificationDTO(Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, "ما حالة عضويتي؟"),
                new TestingAuthenticationToken("member@cxa.sa", null, "ROLE_MEMBER"));

        assertThat(response.answer()).contains("انتهت الصلاحية").doesNotContain("تذكير بالتجديد");
    }

    @Test
    void execute_shouldUseEnglishFallbackSchedule_whenWelcomePostDateMissing() {
        MemberRepository members = mock(MemberRepository.class);
        MemberVerificationSkill wiredSkill = new MemberVerificationSkill(tool, members, null, null);
        Member m = new Member();
        m.setMembershipNumber("ATH-00001051");
        m.setStatus(Member.Status.ACTIVE);
        MembershipTier tier = new MembershipTier();
        tier.setCode("AMBASSADOR");
        tier.setNameAr("سفير");
        tier.setNameEn("Ambassador");
        m.setTier(tier);
        m.setWelcomePostStatus(Member.WelcomePostStatus.SCHEDULED);
        m.setWelcomePostScheduledFor(null);
        when(members.findByEmailIgnoreCase("amb@cxa.sa")).thenReturn(Optional.of(m));

        ChatResponseDTO response = wiredSkill.execute(
                new IntentClassificationDTO(Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, "What is my welcome post schedule?"),
                new TestingAuthenticationToken("amb@cxa.sa", null, "ROLE_MEMBER"));

        assertThat(response.answer()).contains("the upcoming weekly schedule").doesNotContain("الجدول الأسبوعي القادم");
    }

    @Test
    void execute_shouldIncludeUpgradeGuidance_whenAffiliateAsksToUpgradeWithoutHamza() {
        MemberRepository members = mock(MemberRepository.class);
        MembershipTierRepository tiers = mock(MembershipTierRepository.class);
        MemberVerificationSkill wiredSkill = new MemberVerificationSkill(tool, members, tiers, null);

        MembershipTier affiliate = new MembershipTier();
        affiliate.setCode("AFFILIATE");
        affiliate.setNameAr("منتسب");
        affiliate.setNameEn("Affiliate");
        affiliate.setAnnualFeeHalalas(25000);

        MembershipTier ambassador = new MembershipTier();
        ambassador.setCode("AMBASSADOR");
        ambassador.setNameAr("سفير");
        ambassador.setNameEn("Ambassador");
        ambassador.setAnnualFeeHalalas(75000);

        Member m = new Member();
        m.setMembershipNumber("ATH-00001052");
        m.setStatus(Member.Status.ACTIVE);
        m.setTier(affiliate);

        when(members.findByEmailIgnoreCase("aff@cxa.sa")).thenReturn(Optional.of(m));
        when(tiers.findByCode("AMBASSADOR")).thenReturn(Optional.of(ambassador));

        ChatResponseDTO response = wiredSkill.execute(
                new IntentClassificationDTO(Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, "ارقي عضويتي"),
                new TestingAuthenticationToken("aff@cxa.sa", null, "ROLE_MEMBER"));

        assertThat(response.answer()).contains("الترقية الذاتية إلى سفير").contains("500 ريال سعودي");
    }

    @Test
    void execute_shouldReturnMemberTicketsSummary_whenMemberAsksAboutTickets() {
        MemberRepository members = mock(MemberRepository.class);
        SupportTicketRepository tickets = mock(SupportTicketRepository.class);
        MemberVerificationSkill wiredSkill = new MemberVerificationSkill(tool, members, null, null, tickets);

        UUID memberId = UUID.fromString("00000000-0000-0000-0000-000000000042");
        Member m = new Member();
        m.setId(memberId);
        m.setMembershipNumber("ATH-00001053");
        m.setStatus(Member.Status.ACTIVE);

        SupportTicket openTicket = new SupportTicket();
        openTicket.setId(UUID.fromString("11111111-1111-1111-1111-111111111111"));
        openTicket.setStatus(SupportTicket.Status.OPEN);
        openTicket.setSummaryAr("المالية: تكلفة العضوية");

        when(members.findByEmailIgnoreCase("member@cxa.sa")).thenReturn(Optional.of(m));
        when(tickets.findByMemberIdOrderByCreatedAtDesc(memberId)).thenReturn(List.of(openTicket));

        ChatResponseDTO response = wiredSkill.execute(
                new IntentClassificationDTO(Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, "ما حالة تذاكري؟"),
                new TestingAuthenticationToken("member@cxa.sa", null, "ROLE_MEMBER"));

        assertThat(response.answer()).contains("1 نشطة").contains("11111111").contains("المالية: تكلفة العضوية");
        assertThat(response.redirectPath()).isEqualTo("/member/tickets");
    }
}
