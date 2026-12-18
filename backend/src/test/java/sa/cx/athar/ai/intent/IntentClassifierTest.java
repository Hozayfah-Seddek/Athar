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
        assertThat(classifier.classify("ما ملخص التحويلات البنكية المعلقة؟").intent()).isEqualTo(Intent.STAFF_COMMAND);
        assertThat(classifier.classify("ما حالة التحويلات البنكية؟").intent()).isEqualTo(Intent.STAFF_COMMAND);
        assertThat(classifier.classify("show pending bank transfers").intent()).isEqualTo(Intent.STAFF_COMMAND);
    }

    @Test
    void routesPersonalBankTransferStatusToMemberVerification_andGeneralUpgradeToInformational() {
        assertThat(classifier.classify("ما حالة التحويلات البنكية الخاصة بي؟").intent()).isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("ما حالة التحويل البنكي الخاص بي؟").intent()).isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("check my bank transfer status").intent()).isEqualTo(Intent.MEMBER_VERIFICATION);

        assertThat(classifier.classify("كم فرق الترقية إلى السفير؟").intent()).isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("what are the upgrade rules and fees?").intent()).isEqualTo(Intent.INFORMATIONAL);

        assertThat(classifier.classify("أريد ترقية عضويتي").intent()).isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("upgrade my membership").intent()).isEqualTo(Intent.MEMBER_VERIFICATION);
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

    @Test
    void fastPathsUnambiguousCommandsAndEscalationWithoutCallingLlm() {
        ChatClient chatClient = mock(ChatClient.class, RETURNS_DEEP_STUBS);
        ModelClientProperties props = mock(ModelClientProperties.class);
        when(props.mockMode()).thenReturn(false);
        IntentClassifier semantic = new IntentClassifier(new PrivacyFilter(), chatClient, props);

        assertThat(semantic.classify("حالة تذاكري").intent()).isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(semantic.classify("ما هي فئات العضوية؟").intent()).isEqualTo(Intent.INFORMATIONAL);
        assertThat(semantic.classify("أنشئ فئة جديدة").intent()).isEqualTo(Intent.STAFF_COMMAND);
        assertThat(semantic.classify("show pending bank transfers").intent()).isEqualTo(Intent.STAFF_COMMAND);
        assertThat(semantic.classify("show pending bank transfers").department()).isEqualTo(Department.FINANCE);
        assertThat(semantic.classify("ما حالة التحويل البنكي الخاص بي؟").department()).isEqualTo(Department.FINANCE);
        IntentClassificationDTO esc = semantic.classifyForEscalation("سؤال غير موجود 0551234567", "FINANCE");
        assertThat(esc.department()).isEqualTo(Department.FINANCE);
        assertThat(esc.redactedText()).doesNotContain("0551234567");
        verifyNoInteractions(chatClient);

        // Page paths and broad policy questions must NOT be fast-pathed as STAFF_COMMAND
        when(chatClient.prompt().system(anyString()).user(anyString()).call().content())
                .thenReturn("{\"intent\":\"INFORMATIONAL\",\"department\":\"MEMBERSHIP\"}");
        clearInvocations(chatClient);
        assertThat(semantic.classify("/member/tickets").intent()).isEqualTo(Intent.INFORMATIONAL);
        assertThat(semantic.classify("what is your policy on bank transfers?").intent()).isEqualTo(Intent.INFORMATIONAL);
        verify(chatClient, times(2)).prompt();
    }

    @Test
    void routesExplicitTicketRequestsAndNewMembershipCommands() {
        IntentClassificationDTO arTicket = classifier.classify("أريد فتح تذكرة استعلامية عن تكلفة العضوية في الفترة المقبلة");
        assertThat(arTicket.intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(arTicket.department()).isEqualTo(Department.FINANCE);

        IntentClassificationDTO enTicket = classifier.classify("I need to open a ticket about my invoice");
        assertThat(enTicket.intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(enTicket.department()).isEqualTo(Department.FINANCE);

        assertThat(classifier.classify("حالة تذاكري").intent()).isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("make a new membership, called VIP priced 500").intent())
                .isEqualTo(Intent.STAFF_COMMAND);
    }

    @Test
    void doesNotFastPathTicketStatusOrProceduralTicketQuestionsToSupportTicket() {
        ChatClient chatClient = mock(ChatClient.class, RETURNS_DEEP_STUBS);
        ModelClientProperties props = mock(ModelClientProperties.class);
        when(props.mockMode()).thenReturn(false);
        when(chatClient.prompt().system(anyString()).user(anyString()).call().content())
                .thenReturn("{\"intent\":\"INFORMATIONAL\",\"department\":\"MEMBERSHIP\"}");
        clearInvocations(chatClient);

        IntentClassifier semanticClassifier = new IntentClassifier(new PrivacyFilter(), chatClient, props);

        assertThat(semanticClassifier.classify("كيف أفتح تذكرة دعم؟").intent()).isEqualTo(Intent.INFORMATIONAL);
        assertThat(semanticClassifier.classify("how to open a ticket?").intent()).isEqualTo(Intent.INFORMATIONAL);
        verify(chatClient, times(2)).prompt();

        assertThat(classifier.classify("كيف أفتح تذكرة دعم؟").intent()).isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("ما حالة تذكرة الدعم الخاصة بي؟").intent()).isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("what is my support ticket status?").intent()).isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("أريد فتح تذكرة عن التحويل البنكي").intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(classifier.classify("أريد فتح تذكرة عن حالة التحويل البنكي").intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(classifier.classify("open a ticket about my bank transfer status").intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(semanticClassifier.classify("أريد فتح تذكرة عن حالة التحويل البنكي").intent()).isEqualTo(Intent.SUPPORT_TICKET);

        assertThat(classifier.classify("لا أريد فتح تذكرة، أريد فقط معرفة حالة تذكرتي").intent())
                .isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("لا تفتح تذكرة، شيك على حالة التحويل البنكي الخاص بي").intent())
                .isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("don't open a ticket, just check my ticket status").intent())
                .isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("do not open a ticket, what is my bank transfer status?").intent())
                .isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("لا، أريد معرفة تكلفة العضوية، لذا أحتاج فتح تذكرة دعم فوراً").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(classifier.classify("لا أريد أن أفتح تذكرة دعم").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("أريد أن أفتح تذكرة دعم").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(classifier.classify("فضلا افتح تذكرة دعم").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(classifier.classify("لا افتح تذكرة دعم").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("ولا أريد فتح تذكرة، أريد فقط معرفة حالة تذكرتي").intent())
                .isEqualTo(Intent.MEMBER_VERIFICATION);
        assertThat(classifier.classify("ولا أريد أن أفتح تذكرة دعم").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("لا أريد التحدث مع موظف، أريد فتح تذكرة دعم").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(classifier.classify("لا أريد أن أفتح تذكرة عن الفاتورة، بل أريد فتح تذكرة عن العضوية").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(classifier.classify("I don't want to talk to a human, just open a ticket").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);

        // Negated creation with intervening words stays non-SUPPORT_TICKET
        assertThat(classifier.classify("لا أريد الآن فتح تذكرة دعم").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("لا أريد منك فتح تذكرة دعم").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("I don't really want you to open a new support ticket").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("please do not currently open a ticket").intent())
                .isEqualTo(Intent.INFORMATIONAL);

        // Bare ticket nouns & existing-ticket actions do not classify as SUPPORT_TICKET
        assertThat(classifier.classify("تذكرة دعم").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("support ticket").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("أريد إغلاق تذكرة الدعم").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("close my support ticket").intent())
                .isNotEqualTo(Intent.SUPPORT_TICKET);
        assertThat(classifier.classify("close the support ticket").intent())
                .isNotEqualTo(Intent.SUPPORT_TICKET);

        // Department reflects affirmative request while preserving full redactedText
        String mixedAr = "لا أريد أن أفتح تذكرة عن الفاتورة، بل أريد فتح تذكرة عن العضوية";
        IntentClassificationDTO mixedArRes = classifier.classify(mixedAr);
        assertThat(mixedArRes.intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(mixedArRes.department()).isEqualTo(Department.MEMBERSHIP);
        assertThat(mixedArRes.redactedText()).isEqualTo(mixedAr);

        String mixedEn = "I don't want to open a ticket about my invoice, please open a ticket about the workshop";
        IntentClassificationDTO mixedEnRes = classifier.classify(mixedEn);
        assertThat(mixedEnRes.intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(mixedEnRes.department()).isEqualTo(Department.EVENTS);
        assertThat(mixedEnRes.redactedText()).isEqualTo(mixedEn);

        assertThat(classifier.classify("لا، أريد معرفة تكلفة العضوية، لذا أحتاج فتح تذكرة دعم فوراً").department())
                .isEqualTo(Department.FINANCE);
        assertThat(classifier.classify("لم يتم تفعيل عضويتي وأريد فتح تذكرة").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);

        // Negation in a problem statement must not suppress a later affirmative ticket-creation request
        IntentClassificationDTO payFail = classifier.classify("my payment didn't go through please open a ticket");
        assertThat(payFail.intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(payFail.department()).isEqualTo(Department.FINANCE);

        assertThat(classifier.classify("I cannot log in please open a ticket").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);

        IntentClassificationDTO invoiceUnpaid = classifier.classify("my invoice was not paid i want to open a ticket");
        assertThat(invoiceUnpaid.intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(invoiceUnpaid.department()).isEqualTo(Department.FINANCE);

        assertThat(classifier.classify("بطاقتي لا تعمل أريد فتح تذكرة").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);

        IntentClassificationDTO receiptMissing = classifier.classify("لم يصلني إيصال الدفع أريد فتح تذكرة");
        assertThat(receiptMissing.intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(receiptMissing.department()).isEqualTo(Department.FINANCE);

        // Preserve negation across parenthetical interruptions in both no-model and semantic-router paths
        String interruptedEn = "Please do not, under any circumstances, open a ticket about my invoice";
        assertThat(classifier.classify(interruptedEn).intent()).isEqualTo(Intent.INFORMATIONAL);
        clearInvocations(chatClient);
        IntentClassificationDTO interruptedRouted = semanticClassifier.classify(interruptedEn);
        assertThat(interruptedRouted.intent()).isEqualTo(Intent.INFORMATIONAL);
        verify(chatClient, times(1)).prompt();

        assertThat(classifier.classify("I do not, at this time, want to open a ticket").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("لا أريد، تحت أي ظرف، فتح تذكرة عن الفاتورة").intent())
                .isEqualTo(Intent.INFORMATIONAL);

        IntentClassificationDTO explicitReversal = classifier.classify("لا، أريد فتح تذكرة عن الفاتورة، شكراً");
        assertThat(explicitReversal.intent()).isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(explicitReversal.department()).isEqualTo(Department.FINANCE);

        // Negated attempt construction must not classify as SUPPORT_TICKET or bypass semantic router
        String attemptNegated = "Please do not attempt to open a ticket";
        assertThat(classifier.classify(attemptNegated).intent()).isEqualTo(Intent.INFORMATIONAL);
        clearInvocations(chatClient);
        assertThat(semanticClassifier.classify(attemptNegated).intent()).isEqualTo(Intent.INFORMATIONAL);
        verify(chatClient, times(1)).prompt();

        // Negation carries across coordinated actions in the same clause, but not across a boundary
        String coordinatedNegated = "do not open a ticket or talk to a human";
        assertThat(classifier.classify(coordinatedNegated).intent()).isEqualTo(Intent.INFORMATIONAL);
        clearInvocations(chatClient);
        assertThat(semanticClassifier.classify(coordinatedNegated).intent()).isEqualTo(Intent.INFORMATIONAL);
        verify(chatClient, times(1)).prompt();

        assertThat(classifier.classify("do not open a ticket about my invoice or talk to a human").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("لا أريد فتح تذكرة أو التحدث مع موظف").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("do not open a ticket, please talk to a human").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);

        // Comma-separated affirmative action clause must NOT be consumed by parenthetical negation collapse
        assertThat(classifier.classify("I cannot, open a ticket about my invoice, please").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(classifier.classify("I did not, please open a ticket, thanks").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);

        // Trailing "and" in an independent affirmative clause must NOT inherit prior negation
        assertThat(classifier.classify("do not open a ticket and my payment failed and talk to a human").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);
        assertThat(classifier.classify("don't talk to a human and open a ticket").intent())
                .isEqualTo(Intent.SUPPORT_TICKET);

        // Parenthesized action under preceding negation remains negated
        assertThat(classifier.classify("do not (open a ticket about my invoice)").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("please do not (open a ticket or talk to a human)").intent())
                .isEqualTo(Intent.INFORMATIONAL);

        // Long topic modifiers (>5 words) stay within negated coordination scope
        assertThat(classifier.classify("do not open a ticket about my recent annual membership renewal invoice or talk to a human").intent())
                .isEqualTo(Intent.INFORMATIONAL);
        assertThat(classifier.classify("لا أريد فتح تذكرة عن مشكلة تجديد العضوية السنوية والفاتورة المتأخرة أو التحدث مع موظف").intent())
                .isEqualTo(Intent.INFORMATIONAL);
    }
}
