package sa.cx.athar.ai.rag;

import org.junit.jupiter.api.Test;
import org.springframework.ai.document.Document;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class BylawDocumentLoaderTest {

    @Test
    void splitsOneDocumentPerArticleWithCitationMetadata() {
        String md = """
                # لائحة العضويات
                > مقدمة لا تُفهرس
                ## المادة 1: التعريفات
                نص أول.
                ## المادة 4: المدة
                نص رابع.
                """;
        List<Document> docs = BylawDocumentLoader.parse("m.md", md);

        assertThat(docs).hasSize(2);
        assertThat(docs.get(1).getMetadata())
                .containsEntry(BylawDocumentLoader.META_SOURCE, "لائحة العضويات")
                .containsEntry(BylawDocumentLoader.META_ARTICLE, "المادة 4");
        assertThat(new CitationFormatter().citations(docs.subList(1, 2)))
                .containsExactly("[المصدر: لائحة العضويات - المادة 4]");
    }
}
