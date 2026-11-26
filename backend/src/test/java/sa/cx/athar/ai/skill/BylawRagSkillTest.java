package sa.cx.athar.ai.skill;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.ai.document.Document;
import sa.cx.athar.ai.config.ModelClientProperties;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.ConfidenceEvaluator;
import sa.cx.athar.ai.guardrails.HandoffTicketService;
import sa.cx.athar.ai.intent.Intent;
import sa.cx.athar.ai.rag.SemanticSearchService;
import sa.cx.athar.model.SupportTicket.Department;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class BylawRagSkillTest {

    @Mock
    private SemanticSearchService search;
    @Mock
    private ConfidenceEvaluator confidence;
    @Mock
    private HandoffTicketService handoff;
    @Mock
    private ModelClientProperties props;

    @InjectMocks
    private BylawRagSkill skill;

    @Test
    void execute_shouldHandoffWhenInMockMode() {
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.INFORMATIONAL, Department.LEGAL, "ما هي شروط العضوية؟");
        when(props.mockMode()).thenReturn(true);
        when(handoff.open(dto, null, null, null)).thenReturn(new HandoffTicketService.Result(null, true));

        ChatResponseDTO response = skill.execute(dto, null);

        assertThat(response.answer()).isEqualTo(BylawRagSkill.REQUESTER_DETAILS_REQUIRED_MSG);
        assertThat(response.handoffTicketId()).isNull();
        assertThat(response.requesterDetailsRequired()).isTrue();
        verify(search, never()).search(any());
    }

    @Test
    void execute_shouldAnswerWithCitations_whenConfident() {
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.INFORMATIONAL, Department.LEGAL, "ما هي شروط العضوية؟");
        when(props.mockMode()).thenReturn(false);

        Document doc = new Document("نص المادة");
        List<Document> matches = List.of(doc);
        when(search.search("ما هي شروط العضوية؟")).thenReturn(matches);
        when(confidence.isConfident(matches)).thenReturn(true);
        when(confidence.confidentOnly(matches)).thenReturn(matches);
        when(search.answer("ما هي شروط العضوية؟", matches)).thenReturn(
                new SemanticSearchService.Answer("شروط العضوية هي...", List.of("[المصدر: لائحة العضويات - المادة 3]"))
        );

        ChatResponseDTO response = skill.execute(dto, null);

        assertThat(response.answer()).isEqualTo("شروط العضوية هي...");
        assertThat(response.citations()).containsExactly("[المصدر: لائحة العضويات - المادة 3]");
        assertThat(response.handoffTicketId()).isNull();
    }

    @Test
    void execute_shouldHandoffWhenConfidenceLow() {
        IntentClassificationDTO dto = new IntentClassificationDTO(
                Intent.INFORMATIONAL, Department.LEGAL, "سؤال غير موجود باللوائح");
        when(props.mockMode()).thenReturn(false);

        List<Document> matches = List.of(new Document("غير مطابق"));
        when(search.search("سؤال غير موجود باللوائح")).thenReturn(matches);
        when(confidence.isConfident(matches)).thenReturn(false);
        when(handoff.open(dto, null, null, null)).thenReturn(new HandoffTicketService.Result(null, true));

        ChatResponseDTO response = skill.execute(dto, null);

        assertThat(response.answer()).isEqualTo(BylawRagSkill.REQUESTER_DETAILS_REQUIRED_MSG);
        assertThat(response.handoffTicketId()).isNull();
        assertThat(response.requesterDetailsRequired()).isTrue();
    }
}
