package sa.cx.athar.ai.config;

import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.util.concurrent.CompletableFuture;

/**
 * Warms up the LLM HTTP client and TLS connection pool asynchronously after boot
 * so the first user message avoids cold-connection latency.
 */
@Slf4j
@Component
@ConditionalOnAiEnabled
public class AiWarmupRunner {

    private final ChatClient chatClient;
    private final ModelClientProperties props;

    public AiWarmupRunner(ObjectProvider<ChatClient> chatClientProvider, ModelClientProperties props) {
        this.chatClient = chatClientProvider != null ? chatClientProvider.getIfAvailable() : null;
        this.props = props;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void warmupAsync() {
        if (props == null || props.mockMode() || chatClient == null) {
            return;
        }
        CompletableFuture.runAsync(() -> {
            try {
                chatClient.prompt()
                        .system("Reply OK")
                        .user("ping")
                        .call()
                        .content();
                log.debug("AI chat client warmup completed");
            } catch (Exception e) {
                log.debug("AI chat client warmup skipped: {}", e.getMessage());
            }
        });
    }
}
