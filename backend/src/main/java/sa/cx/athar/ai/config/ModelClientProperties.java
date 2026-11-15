package sa.cx.athar.ai.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Binds athar.ai.* (see application.yml). Provider wiring itself goes through spring.ai.openai.*. */
@ConfigurationProperties(prefix = "athar.ai")
public record ModelClientProperties(boolean enabled, double confidenceThreshold, Rag rag, OpenAi openai) {

    public record Rag(String bylawsPath, int topK) {}

    public record OpenAi(String apiKey, String model, String embeddingModel) {}

    /** True when no real key was supplied; the assistant then hands every question off to staff. */
    public boolean mockMode() {
        return openai == null || openai.apiKey() == null || openai.apiKey().isBlank()
                || "mock-key".equals(openai.apiKey());
    }
}
