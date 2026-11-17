package sa.cx.athar.ai.intent;

import org.junit.jupiter.api.Test;
import org.springframework.ai.chat.client.ChatClient;
import sa.cx.athar.ai.config.ModelClientProperties;
import sa.cx.athar.ai.dto.IntentClassificationDTO;
import sa.cx.athar.ai.guardrails.PrivacyFilter;
import sa.cx.athar.model.SupportTicket.Department;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

class IntentClassifierTest {

    private final IntentClassifier classifier = new IntentClassifier(new PrivacyFilter());

    @Test
    void routesVerification() {
        IntentClassificationDTO c = classifier.classify("هل العضوية ATH-00001234 سارية؟");
        assertThat(c.intent()).isEqualTo(Intent.MEMBER_VERIFICATION);
    }

    @Test
    void routesStaffCommand() {
        assertThat(classifier.classify("أنشئ فئة جديدة للشركات").intent()).isEqualTo(Intent.STAFF_COMMAND);
    }

    @Test
    void routesFinanceAndRedacts() {
        IntentClassificationDTO c = classifier.classify("كيف أسترد الرسوم؟ جوالي 0551234567");
        assertThat(c.intent()).isEqualTo(Intent.INFORMATIONAL);
        assertThat(c.department()).isEqualTo(Department.FINANCE);
        assertThat(c.redactedText()).doesNotContain("0551234567");
    }

    @Test
    void defaultsToMembership() {
        assertThat(classifier.classify("ما مزايا فئة السفير؟").department()).isEqualTo(Department.MEMBERSHIP);
    }

    @Test
    void routesViaCloudSemanticRouter_whenModelClientActive() {
        ChatClient chatClient = mock(ChatClient.class, RETURNS_DEEP_STUBS);
        ModelClientProperties props = mock(ModelClientProperties.class);
        when(props.mockMode()).thenReturn(false);

        String jsonResponse = "```json\n{\"intent\":\"INFORMATIONAL\",\"department\":\"EVENTS\"}\n```";
        when(chatClient.prompt().system(anyString()).user(anyString()).call().content()).thenReturn(jsonResponse);

        IntentClassifier semanticClassifier = new IntentClassifier(new PrivacyFilter(), chatClient, props);
        // Query has no keyword match for EVENTS so keyword classifier would default to MEMBERSHIP.
        // Getting EVENTS proves cloud model semantic routing took precedence.
        IntentClassificationDTO result = semanticClassifier.classify("When is your next summit?");

        assertThat(result.intent()).isEqualTo(Intent.INFORMATIONAL);
        assertThat(result.department()).isEqualTo(Department.EVENTS);
    }

    @Test
    void fallsBackToKeywords_whenSemanticRouterReturnsUnsupportedValues() {
        ChatClient chatClient = mock(ChatClient.class, RETURNS_DEEP_STUBS);
        ModelClientProperties props = mock(ModelClientProperties.class);
        when(props.mockMode()).thenReturn(false);

        String invalidJsonResponse = "{\"intent\":\"INVALID_INTENT\",\"department\":\"UNKNOWN_DEPT\"}";
        when(chatClient.prompt().system(anyString()).user(anyString()).call().content()).thenReturn(invalidJsonResponse);

        IntentClassifier semanticClassifier = new IntentClassifier(new PrivacyFilter(), chatClient, props);
        IntentClassificationDTO result = semanticClassifier.classify("كيف أسدد الرسوم؟");

        assertThat(result.intent()).isEqualTo(Intent.INFORMATIONAL);
        assertThat(result.department()).isEqualTo(Department.FINANCE);
    }

    @Test
    void fallsBackToKeywords_whenSemanticRouterThrowsException() {
        ChatClient chatClient = mock(ChatClient.class, RETURNS_DEEP_STUBS);
        ModelClientProperties props = mock(ModelClientProperties.class);
        when(props.mockMode()).thenReturn(false);

        when(chatClient.prompt().system(anyString()).user(anyString()).call().content())
                .thenThrow(new RuntimeException("API quota exceeded"));

        IntentClassifier semanticClassifier = new IntentClassifier(new PrivacyFilter(), chatClient, props);
        IntentClassificationDTO result = semanticClassifier.classify("أنشئ فئة جديدة");

        assertThat(result.intent()).isEqualTo(Intent.STAFF_COMMAND);
    }
}
