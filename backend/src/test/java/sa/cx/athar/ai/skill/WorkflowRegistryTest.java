package sa.cx.athar.ai.skill;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class WorkflowRegistryTest {

    private final WorkflowRegistry registry = new WorkflowRegistry();

    @Test
    void findMatchByQuery_shouldMatchOnboarding() {
        var match = registry.findMatchByQuery("كيف أقوم بالتسجيل في الجمعية؟");
        assertThat(match).isPresent();
        assertThat(match.get().concept()).isEqualTo(WorkflowRegistry.CONCEPT_ONBOARDING);
        assertThat(match.get().howStep().targetPath()).isEqualTo("/register");
    }

    @Test
    void findMatchByQuery_shouldPrioritizeRenewalOverOnboardingKeywords() {
        // "تجديد اشتراك" contains "اشتراك" but renewal must take precedence
        var match = registry.findMatchByQuery("أريد تجديد اشتراك عضويتي");
        assertThat(match).isPresent();
        assertThat(match.get().concept()).isEqualTo(WorkflowRegistry.CONCEPT_RENEWAL);
    }

    @Test
    void findMatchByQuery_shouldExcludeLoginFromOnboarding() {
        // "تسجيل الدخول" contains "تسجيل" but must be excluded from onboarding workflow
        var match = registry.findMatchByQuery("تسجيل الدخول");
        assertThat(match).isEmpty();
    }

    @Test
    void findMatchByQuery_shouldMatchStudio() {
        var match = registry.findMatchByQuery("أريد استخراج بطاقة لينكد ان");
        assertThat(match).isPresent();
        assertThat(match.get().concept()).isEqualTo(WorkflowRegistry.CONCEPT_STUDIO);
        assertThat(match.get().howStep().targetPath()).isEqualTo("/studio");
    }

    @Test
    void findWorkflowStep_shouldReturnDirectionalStep() {
        var nextStep = registry.findWorkflowStep(WorkflowRegistry.CONCEPT_ONBOARDING, "next");
        assertThat(nextStep).isPresent();
        assertThat(nextStep.get().targetPath()).isEqualTo("/member");

        var prevStep = registry.findWorkflowStep(WorkflowRegistry.CONCEPT_ONBOARDING, "before");
        assertThat(prevStep).isPresent();
        assertThat(prevStep.get().targetPath()).isEqualTo("/tiers");
    }
}
