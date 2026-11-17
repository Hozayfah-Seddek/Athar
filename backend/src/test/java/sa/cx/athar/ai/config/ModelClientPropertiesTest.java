package sa.cx.athar.ai.config;

import org.junit.jupiter.api.Test;
import org.springframework.ai.model.openai.autoconfigure.OpenAiChatProperties;
import org.springframework.ai.model.openai.autoconfigure.OpenAiEmbeddingProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

import static org.assertj.core.api.Assertions.assertThat;

class ModelClientPropertiesTest {

    @Configuration
    @EnableConfigurationProperties(ModelClientProperties.class)
    static class TestConfig {}

    @Configuration
    @EnableConfigurationProperties(OpenAiChatProperties.class)
    static class ChatPropConfig {}

    @Configuration
    @EnableConfigurationProperties({OpenAiChatProperties.class, OpenAiEmbeddingProperties.class})
    static class IndependentChatAndEmbeddingConfig {}

    @Test
    void testIndependentChatAndEmbeddingProperties() {
        new ApplicationContextRunner()
                .withUserConfiguration(IndependentChatAndEmbeddingConfig.class)
                .withPropertyValues(
                        "spring.ai.openai.chat.base-url=https://api.groq.com/openai",
                        "spring.ai.openai.chat.api-key=groq-key",
                        "spring.ai.openai.chat.model=llama-3.3-70b-versatile",
                        "spring.ai.openai.embedding.base-url=https://api.openai.com",
                        "spring.ai.openai.embedding.api-key=openai-key",
                        "spring.ai.openai.embedding.model=text-embedding-3-small"
                )
                .run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    OpenAiChatProperties chatProps = ctx.getBean(OpenAiChatProperties.class);
                    OpenAiEmbeddingProperties embProps = ctx.getBean(OpenAiEmbeddingProperties.class);
                    assertThat(chatProps.getBaseUrl()).isEqualTo("https://api.groq.com/openai");
                    assertThat(chatProps.getApiKey()).isEqualTo("groq-key");
                    assertThat(chatProps.getModel()).isEqualTo("llama-3.3-70b-versatile");
                    assertThat(embProps.getBaseUrl()).isEqualTo("https://api.openai.com");
                    assertThat(embProps.getApiKey()).isEqualTo("openai-key");
                    assertThat(embProps.getModel()).isEqualTo("text-embedding-3-small");
                });
    }

    @Test
    void testModelClientPropertiesBinding() {
        new ApplicationContextRunner()
                .withUserConfiguration(TestConfig.class)
                .withPropertyValues(
                        "athar.ai.enabled=true",
                        "athar.ai.confidence-threshold=0.85",
                        "athar.ai.rag.bylaws-path=classpath:bylaws.md",
                        "athar.ai.rag.top-k=3",
                        "athar.ai.groq.api-key=test-groq-key",
                        "athar.ai.groq.base-url=https://api.groq.com",
                        "athar.ai.groq.chat-model=llama-3"
                )
                .run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    ModelClientProperties props = ctx.getBean(ModelClientProperties.class);
                    assertThat(props.groq()).isNotNull();
                    assertThat(props.groq().apiKey()).isEqualTo("test-groq-key");
                    assertThat(props.groq().baseUrl()).isEqualTo("https://api.groq.com");
                    assertThat(props.groq().chatModel()).isEqualTo("llama-3");
                    assertThat(props.mockMode()).isFalse();
                });
    }

    @Test
    void testGroqUnsetWithOpenAiKeyLeavesMockModeTrue() {
        ModelClientProperties props = new ModelClientProperties(
                true, 0.82, new ModelClientProperties.Rag("path", 4),
                new ModelClientProperties.Groq("", "", ""),
                new ModelClientProperties.OpenAi("sk-valid-key", "gpt-4o", "text-embedding-3-small")
        );
        assertThat(props.mockMode()).isTrue();
    }

    @Test
    void testAbsentEnvVarsLeavesMockModeTrue() {
        new ApplicationContextRunner()
                .withUserConfiguration(TestConfig.class)
                .withPropertyValues(
                        "athar.ai.enabled=true",
                        "athar.ai.confidence-threshold=0.82",
                        "athar.ai.rag.bylaws-path=classpath:ai/bylaws/*.md",
                        "athar.ai.rag.top-k=4",
                        "athar.ai.groq.api-key=",
                        "athar.ai.groq.base-url=https://api.groq.com/openai",
                        "athar.ai.groq.chat-model=llama-3.3-70b-versatile"
                )
                .run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    ModelClientProperties props = ctx.getBean(ModelClientProperties.class);
                    assertThat(props.mockMode()).isTrue();
                });
    }

    @Test
    void testChatModelBinding() {
        new ApplicationContextRunner()
                .withUserConfiguration(ChatPropConfig.class)
                .withPropertyValues(
                        "spring.ai.openai.api-key=test-key",
                        "spring.ai.openai.chat.model=groq-custom-model"
                )
                .run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    OpenAiChatProperties props = ctx.getBean(OpenAiChatProperties.class);
                    assertThat(props.getModel()).isEqualTo("groq-custom-model");
                });
    }

    @Test
    @SuppressWarnings("removal")
    void testChatOptionsModelBinding() {
        new ApplicationContextRunner()
                .withUserConfiguration(ChatPropConfig.class)
                .withPropertyValues(
                        "spring.ai.openai.api-key=test-key",
                        "spring.ai.openai.chat.options.model=groq-options-model"
                )
                .run(ctx -> {
                    assertThat(ctx).hasNotFailed();
                    OpenAiChatProperties props = ctx.getBean(OpenAiChatProperties.class);
                    assertThat(props.getOptions().getModel()).isEqualTo("groq-options-model");
                });
    }
}
