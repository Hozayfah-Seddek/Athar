package sa.cx.athar.ai.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.ConstructorBinding;

/** Binds athar.ai.* (see application.yml). Provider wiring itself goes through spring.ai.openai.*. */
@ConfigurationProperties(prefix = "athar.ai")
public record ModelClientProperties(
        boolean enabled,
        double confidenceThreshold,
        Rag rag,
        Groq groq,
        OpenAi openai) {

    @ConstructorBinding
    public ModelClientProperties(
            boolean enabled,
            double confidenceThreshold,
            Rag rag,
            Groq groq,
            OpenAi openai) {
        this.enabled = enabled;
        this.confidenceThreshold = confidenceThreshold;
        this.rag = rag;
        this.groq = groq;
        this.openai = openai;
    }

    public ModelClientProperties(boolean enabled, double confidenceThreshold, Rag rag, OpenAi openai) {
        this(enabled, confidenceThreshold, rag, null, openai);
    }

    public record Rag(String bylawsPath, int topK) {}

    public record Groq(String apiKey, String baseUrl, String chatModel) {}

    public record OpenAi(String apiKey, String model, String embeddingModel) {}

    /** True when no real key was supplied; the assistant then hands every question off to staff. */
    public boolean mockMode() {
        String key;
        if (groq != null) {
            key = groq.apiKey();
        } else if (openai != null) {
            key = openai.apiKey();
        } else {
            key = null;
        }
        return key == null || key.isBlank() || "mock-key".equals(key);
    }
}
