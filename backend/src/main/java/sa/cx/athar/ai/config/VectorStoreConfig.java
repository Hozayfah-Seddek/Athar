package sa.cx.athar.ai.config;

import org.springframework.ai.embedding.EmbeddingModel;
import org.springframework.ai.vectorstore.SimpleVectorStore;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * ponytail: in-memory store, re-embedded from classpath bylaws on each boot (corpus is a few documents).
 * Upgrade path: spring-ai-starter-vector-store-pgvector on the same PostgreSQL when the corpus grows.
 */
@Configuration
@ConditionalOnAiEnabled
public class VectorStoreConfig {

    @Bean
    VectorStore bylawVectorStore(EmbeddingModel embeddingModel) {
        return SimpleVectorStore.builder(embeddingModel).build();
    }
}
