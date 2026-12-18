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
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;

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
    private static final Pattern SAFE_FILENAME = Pattern.compile("^[a-zA-Z0-9._-]+\\.md$");

    public record BylawSummary(String file, String title, int articles) {}
    public record BylawContent(String file, String title, String content) {}
    public record BylawUpdateResult(String file, String title, int articles, boolean indexed, boolean persisted) {}

    private final ResourcePatternResolver resources;
    private final VectorStore vectorStore;
    private final ModelClientProperties props;

    private final List<String> indexedIds = new ArrayList<>();
    private final Map<String, String> contents = new ConcurrentHashMap<>();
    private final Map<String, String> overrides = new ConcurrentHashMap<>();
    private volatile List<BylawSummary> summaries = List.of();

    @EventListener(ApplicationReadyEvent.class)
    public synchronized void reindex() {
        reindexInternal();
    }

    public synchronized boolean reindexNow() {
        return reindexInternal();
    }

    private boolean reindexInternal() {
        List<Document> docs = new ArrayList<>();
        List<BylawSummary> found = new ArrayList<>();
        try {
            for (Resource r : resources.getResources(props.rag().bylawsPath())) {
                String filename = r.getFilename();
                if (filename == null || filename.equalsIgnoreCase("README.md")) continue;
                String markdown = overrides.getOrDefault(filename, r.getContentAsString(StandardCharsets.UTF_8));
                contents.put(filename, markdown);
                List<Document> articles = parse(filename, markdown);
                docs.addAll(articles);
                found.add(new BylawSummary(filename,
                        articles.isEmpty() ? filename : String.valueOf(articles.getFirst().getMetadata().get(META_SOURCE)),
                        articles.size()));
            }
        } catch (IOException e) {
            log.error("Cannot read bylaws from {}", props.rag().bylawsPath(), e);
            return false;
        }
        summaries = List.copyOf(found);

        if (props.mockMode()) {
            log.warn("AI mock mode (no OPENAI_API_KEY): {} bylaw articles parsed but not embedded; questions will hand off to staff.", docs.size());
            return false;
        }
        try {
            if (!indexedIds.isEmpty()) vectorStore.delete(List.copyOf(indexedIds));
            indexedIds.clear();
            vectorStore.add(docs);
            docs.forEach(d -> indexedIds.add(d.getId()));
            log.info("Indexed {} bylaw articles", docs.size());
            return true;
        } catch (RuntimeException e) {
            // Embedding provider down must not take the platform down; assistant falls back to handoff.
            log.error("Bylaw embedding failed; RAG index is empty", e);
            return false;
        }
    }

    public List<BylawSummary> summaries() {
        return summaries;
    }

    public Optional<BylawContent> getContent(String file) {
        if (file == null || !SAFE_FILENAME.matcher(file).matches()) {
            return Optional.empty();
        }
        String content = contents.get(file);
        if (content == null) {
            return Optional.empty();
        }
        String title = summaries.stream()
                .filter(s -> s.file().equals(file))
                .map(BylawSummary::title)
                .findFirst()
                .orElse(file);
        return Optional.of(new BylawContent(file, title, content));
    }

    public synchronized Optional<BylawUpdateResult> updateContent(String file, String markdown) {
        if (file == null || !SAFE_FILENAME.matcher(file).matches() || !contents.containsKey(file)) {
            return Optional.empty();
        }
        if (markdown == null || markdown.isBlank() || parse(file, markdown).isEmpty()) {
            throw new IllegalArgumentException("Bylaw content must include at least one article heading (## ...)");
        }
        overrides.put(file, markdown);
        contents.put(file, markdown);
        boolean persisted = persistIfLocalSourceExists(file, markdown);
        boolean indexed = reindexInternal();
        return summaries.stream()
                .filter(s -> s.file().equals(file))
                .findFirst()
                .map(s -> new BylawUpdateResult(s.file(), s.title(), s.articles(), indexed, persisted));
    }

    private boolean persistIfLocalSourceExists(String file, String markdown) {
        Path devPath = Path.of("src/main/resources/ai/bylaws").resolve(file).normalize();
        if (devPath.startsWith(Path.of("src/main/resources/ai/bylaws")) && Files.isWritable(devPath)) {
            try {
                Files.writeString(devPath, markdown, StandardCharsets.UTF_8);
                return true;
            } catch (IOException e) {
                log.warn("Updated bylaw {} in memory; could not persist to local file", file, e);
            }
        }
        return false;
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
