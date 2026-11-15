package sa.cx.athar.ai.rag;

import org.springframework.stereotype.Component;
import org.springframework.ai.document.Document;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;

import java.util.LinkedHashSet;
import java.util.List;

/** Renders footnote citations in the fixed form: [المصدر: لائحة العضويات - المادة 4] */
@Component
@ConditionalOnAiEnabled
public class CitationFormatter {

    public List<String> citations(List<Document> sources) {
        LinkedHashSet<String> unique = new LinkedHashSet<>();
        for (Document d : sources) {
            unique.add(cite(String.valueOf(d.getMetadata().get(BylawDocumentLoader.META_SOURCE)),
                    String.valueOf(d.getMetadata().get(BylawDocumentLoader.META_ARTICLE))));
        }
        return List.copyOf(unique);
    }

    static String cite(String source, String article) {
        return "[المصدر: " + source + " - " + article + "]";
    }
}
