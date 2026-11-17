package sa.cx.athar.ai.skill;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.ai.tools.MemberVerificationTool;
import sa.cx.athar.model.SupportTicket.Department;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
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
    }
}
