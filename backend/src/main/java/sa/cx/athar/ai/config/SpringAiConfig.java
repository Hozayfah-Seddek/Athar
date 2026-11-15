package sa.cx.athar.ai.config;

import org.springframework.ai.chat.client.ChatClient;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
@ConditionalOnAiEnabled
@EnableConfigurationProperties(ModelClientProperties.class)
public class SpringAiConfig {

    @Bean
    ChatClient atharChatClient(ChatClient.Builder builder) {
        return builder.build();
    }
}
