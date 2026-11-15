package sa.cx.athar.ai.rag;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.document.Document;
import org.springframework.ai.vectorstore.VectorStore;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.ResourcePatternResolver;
import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;
import sa.cx.athar.ai.config.ModelClientProperties;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Loads verified bylaws (markdown) and indexes one Document per article.
 * File format: "# <bylaw title>" once, then "## المادة N: <heading>" per article.
 */
@Slf4j
@Component
@ConditionalOnAiEnabled
@RequiredArgsConstructor
public class BylawDocumentLoader {

    public static final String META_SOURCE = "source";
    public static final String META_ARTICLE = "article";
    public static final String META_FILE = "file";

    public record BylawSummary(String file, String title, int articles) {}

    private final ResourcePatternResolver resources;
    private final VectorStore vectorStore;
    private final ModelClientProperties props;

    private final List<String> indexedIds = new ArrayList<>();
    private volatile List<BylawSummary> summaries = List.of();

    @EventListener(ApplicationReadyEvent.class)
    public synchronized void reindex() {
        List<Document> docs = new ArrayList<>();
        List<BylawSummary> found = new ArrayList<>();
        try {
            for (Resource r : resources.getResources(props.rag().bylawsPath())) {
                List<Document> articles = parse(r.getFilename(), r.getContentAsString(StandardCharsets.UTF_8));
                docs.addAll(articles);
                found.add(new BylawSummary(r.getFilename(),
                        articles.isEmpty() ? r.getFilename() : String.valueOf(articles.getFirst().getMetadata().get(META_SOURCE)),
                        articles.size()));
            }
        } catch (IOException e) {
            log.error("Cannot read bylaws from {}", props.rag().bylawsPath(), e);
            return;
        }
        summaries = List.copyOf(found);

        if (props.mockMode()) {
            log.warn("AI mock mode (no OPENAI_API_KEY): {} bylaw articles parsed but not embedded; questions will hand off to staff.", docs.size());
            return;
        }
        try {
            if (!indexedIds.isEmpty()) vectorStore.delete(List.copyOf(indexedIds));
            indexedIds.clear();
            vectorStore.add(docs);
            docs.forEach(d -> indexedIds.add(d.getId()));
            log.info("Indexed {} bylaw articles", docs.size());
        } catch (RuntimeException e) {
            // Embedding provider down must not take the platform down; assistant falls back to handoff.
            log.error("Bylaw embedding failed; RAG index is empty", e);
        }
    }

    public List<BylawSummary> summaries() {
        return summaries;
    }

    static List<Document> parse(String file, String markdown) {
        String title = file;
        List<Document> out = new ArrayList<>();
        String article = null;
        StringBuilder body = new StringBuilder();
        for (String line : markdown.split("\\R")) {
            if (line.startsWith("# ")) {
                title = line.substring(2).strip();
            } else if (line.startsWith("## ")) {
                if (article != null) out.add(doc(file, title, article, body));
                article = line.substring(3).strip();
                body.setLength(0);
            } else if (article != null) {
                body.append(line).append('\n');
            }
        }
        if (article != null) out.add(doc(file, title, article, body));
        return out;
    }

    private static Document doc(String file, String title, String heading, StringBuilder body) {
        int colon = heading.indexOf(':');
        String label = (colon > 0 ? heading.substring(0, colon) : heading).strip();
        String text = title + "\n" + heading + "\n" + body.toString().strip();
        return new Document(text, Map.of(META_SOURCE, title, META_ARTICLE, label, META_FILE, file));
    }
}
