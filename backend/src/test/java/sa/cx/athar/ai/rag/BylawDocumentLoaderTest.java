package sa.cx.athar.ai.rag;

import org.junit.jupiter.api.Test;
import org.springframework.ai.document.Document;
import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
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

    @Test
    void loadsCodeOfConductBylawWithValidCitationsAndNoArtifacts() throws IOException {
        String md = new ClassPathResource("ai/bylaws/code-of-conduct.md")
                .getContentAsString(StandardCharsets.UTF_8);

        assertThat(md).doesNotContain("start_span", "end_span", "[حدد الفئات");

        List<Document> docs = BylawDocumentLoader.parse("code-of-conduct.md", md);

        assertThat(docs).hasSize(6);
        for (int i = 0; i < 6; i++) {
            assertThat(docs.get(i).getMetadata())
                    .containsEntry(BylawDocumentLoader.META_SOURCE, "لوائح وسياسات الجمعية وميثاق السلوك")
                    .containsEntry(BylawDocumentLoader.META_ARTICLE, "المادة " + (i + 1))
                    .containsEntry(BylawDocumentLoader.META_FILE, "code-of-conduct.md");
        }
        assertThat(new CitationFormatter().citations(docs.subList(3, 4)))
                .containsExactly("[المصدر: لوائح وسياسات الجمعية وميثاق السلوك - المادة 4]");
    }
}
