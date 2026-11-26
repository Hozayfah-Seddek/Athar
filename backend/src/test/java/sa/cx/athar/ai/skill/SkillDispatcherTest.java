package sa.cx.athar.ai.skill;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.HandoffTicketService;
import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.ai.intent.IntentClassifier;
import sa.cx.athar.ai.skill.annotation.RequiresRole;
import sa.cx.athar.model.SupportTicket.Department;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SkillDispatcherTest {

    @Mock
    private IntentClassifier classifier;
    @Mock
    private HandoffTicketService handoff;
    @Mock
    private Skill verificationSkill;
    @Mock
    private Skill staffSkill;
    @Mock
    private Skill infoSkill;

    private AuthorizationChecker authChecker;
    private SkillDispatcher dispatcher;

    @RequiresRole("ROLE_STAFF")
    private static class StaffSkillStub implements Skill {
        @Override
        public String getName() { return "STAFF_COMMAND"; }
        @Override
        public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
            return new ChatResponseDTO("Staff executed", List.of(), "STAFF_COMMAND", "MEMBERSHIP", null);
        }
    }

    private static class PublicSkillStub implements Skill {
        @Override
        public String getName() { return "MEMBER_VERIFICATION"; }
        @Override
        public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
            return new ChatResponseDTO("Verified", List.of(), "MEMBER_VERIFICATION", "MEMBERSHIP", null);
        }
    }

    private static class InformationalSkillStub implements Skill {
        @Override
        public String getName() { return "INFORMATIONAL"; }
        @Override
        public ChatResponseDTO execute(IntentClassificationDTO c, Authentication auth) {
            return new ChatResponseDTO("Bylaw info", List.of("المصدر"), "INFORMATIONAL", "LEGAL", null);
        }
    }

    @BeforeEach
    void setUp() {
        authChecker = new AuthorizationChecker();
        dispatcher = new SkillDispatcher(
                List.of(new PublicSkillStub(), new StaffSkillStub(), new InformationalSkillStub()),
                classifier,
                authChecker,
                handoff
        );
    }

    @Test
    void dispatch_shouldRouteToPublicSkillWithoutAuth() {
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, "تحقق من ATH-00001001");
        when(classifier.classify(any())).thenReturn(dto);

        ChatResponseDTO response = dispatcher.dispatch("تحقق من ATH-00001001", null);

        assertThat(response.answer()).isEqualTo("Verified");
        assertThat(response.intent()).isEqualTo("MEMBER_VERIFICATION");
    }

    @Test
    void dispatch_shouldDenyProtectedSkillWhenUnauthenticated() {
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.STAFF_COMMAND, Department.MEMBERSHIP, "أنشئ فئة جديدة");
        when(classifier.classify(any())).thenReturn(dto);

        ChatResponseDTO response = dispatcher.dispatch("أنشئ فئة جديدة", null);

        assertThat(response.answer()).isEqualTo(SkillDispatcher.AUTH_DENIED_MSG_AR);
    }

    @Test
    void dispatch_shouldAllowProtectedSkillForStaffUser() {
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.STAFF_COMMAND, Department.MEMBERSHIP, "أنشئ فئة جديدة");
        when(classifier.classify(any())).thenReturn(dto);

        Authentication staffAuth = new UsernamePasswordAuthenticationToken(
                "staff@athar.sa", "secret", List.of(new SimpleGrantedAuthority("ROLE_STAFF")));

        ChatResponseDTO response = dispatcher.dispatch("أنشئ فئة جديدة", staffAuth);

        assertThat(response.answer()).isEqualTo("Staff executed");
    }

    @Test
    void dispatch_shouldHandleSkillExceptionAndCreateHandoffTicket() {
        Skill failingSkill = mock(Skill.class);
        when(failingSkill.getName()).thenReturn("MEMBER_VERIFICATION");
        when(failingSkill.execute(any(), any(), any(), any())).thenThrow(new RuntimeException("DB down"));

        SkillDispatcher faultyDispatcher = new SkillDispatcher(
                List.of(failingSkill, new InformationalSkillStub()),
                classifier,
                authChecker,
                handoff
        );

        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.MEMBER_VERIFICATION, Department.MEMBERSHIP, "تحقق من ATH-00001001");
        UUID ticketId = UUID.fromString("00000000-0000-0000-0000-000000000042");
        when(classifier.classify(any())).thenReturn(dto);
        when(handoff.open(dto, null, null, null)).thenReturn(new HandoffTicketService.Result(ticketId, false));

        ChatResponseDTO response = faultyDispatcher.dispatch("تحقق من ATH-00001001", null);

        assertThat(response.handoffTicketId()).isEqualTo(ticketId);
        assertThat(response.answer()).isEqualTo(BylawRagSkill.HANDOFF_MSG);
    }

    @Test
    void isArabicText_shouldDetectArabicAndEnglish() {
        assertThat(SkillDispatcher.isArabicText("مرحبا بك")).isTrue();
        assertThat(SkillDispatcher.isArabicText("Hello world")).isFalse();
    }

    @Test
    void dispatch_shouldResolveDirectionalWorkflowSteps() {
        WorkflowRegistry workflowRegistry = new WorkflowRegistry();
        SkillDispatcher wfDispatcher = new SkillDispatcher(
                List.of(new InformationalSkillStub()),
                classifier,
                authChecker,
                handoff,
                null,
                workflowRegistry
        );

        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.INFORMATIONAL, Department.MEMBERSHIP, "ماذا بعد التسجيل؟");
        when(classifier.classify(any())).thenReturn(dto);

        // Next step
        ChatResponseDTO nextRes = wfDispatcher.dispatch("ماذا بعد التسجيل؟", null);
        assertThat(nextRes.citations()).containsExactly("/member");

        // Prev step
        ChatResponseDTO prevRes = wfDispatcher.dispatch("ماذا قبل التسجيل؟", null);
        assertThat(prevRes.citations()).containsExactly("/tiers");

        // How step
        ChatResponseDTO howRes = wfDispatcher.dispatch("كيف أقوم بالتسجيل؟", null);
        assertThat(howRes.citations()).containsExactly("/register");
    }

    @Test
    void dispatch_shouldNotMatchNextStepOnSubstringsLikeAuthentication() {
        WorkflowRegistry workflowRegistry = new WorkflowRegistry();
        SkillDispatcher wfDispatcher = new SkillDispatcher(
                List.of(new InformationalSkillStub()),
                classifier,
                authChecker,
                handoff,
                null,
                workflowRegistry
        );

        String query = "How do I register using two-factor authentication?";
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.INFORMATIONAL, Department.MEMBERSHIP, query);
        when(classifier.classify(any())).thenReturn(dto);

        // "authentication" contains "then" but word boundary prevents matching nextStep
        ChatResponseDTO res = wfDispatcher.dispatch(query, null);
        assertThat(res.citations()).containsExactly("/register");
    }

    @Test
    void dispatch_genericCardQueryShouldResolveToMemberNotStudio() {
        WorkflowRegistry workflowRegistry = new WorkflowRegistry();
        SitemapRegistry sitemapRegistry = new SitemapRegistry();
        SkillDispatcher fullDispatcher = new SkillDispatcher(
                List.of(new InformationalSkillStub()),
                classifier,
                authChecker,
                handoff,
                sitemapRegistry,
                workflowRegistry
        );

        String query = "أين أجد بطاقة العضوية؟";
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.INFORMATIONAL, Department.MEMBERSHIP, query);
        when(classifier.classify(any())).thenReturn(dto);

        ChatResponseDTO res = fullDispatcher.dispatch(query, null);
        // Generic card query should bypass studio workflow and hit sitemap nav.member (/member)
        assertThat(res.citations()).containsExactly("/member");
    }
}
