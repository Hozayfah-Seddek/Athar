package sa.cx.athar.ai.rag;

import lombok.RequiredArgsConstructor;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.SearchRequest;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.stereotype.Service;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.config.ModelClientProperties;

import java.util.List;
import java.util.stream.Collectors;

/** Retrieval over vectorised bylaws + grounded answer generation with mandatory citations. */
@Service
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class SemanticSearchService {

    public record Answer(String text, List<String> citations) {}

    private final VectorStore vectorStore;
    private final ChatClient chatClient;
    private final CitationFormatter citations;
    private final ModelClientProperties props;

    @Value("classpath:ai/prompts/rag-system-ar.st")
    private Resource systemPrompt;

    /** Returns top-k matches with cosine scores; the caller decides via ConfidenceEvaluator. */
    public List<Document> search(String redactedQuestion) {
        return vectorStore.similaritySearch(SearchRequest.builder()
                .query(redactedQuestion)
                .topK(props.rag().topK())
                .build());
    }

    /** sources must already be filtered by ConfidenceEvaluator. */
    public Answer answer(String redactedQuestion, List<Document> sources) {
        List<String> cites = citations.citations(sources);
        String context = sources.stream()
                .map(d -> CitationFormatter.cite(
                        String.valueOf(d.getMetadata().get(BylawDocumentLoader.META_SOURCE)),
                        String.valueOf(d.getMetadata().get(BylawDocumentLoader.META_ARTICLE))) + "\n" + d.getText())
                .collect(Collectors.joining("\n\n---\n\n"));
        String text = chatClient.prompt()
                .system(s -> s.text(systemPrompt).param("context", context))
                .user(redactedQuestion)
                .call()
                .content();
        return new Answer(text, cites);
    }
}
