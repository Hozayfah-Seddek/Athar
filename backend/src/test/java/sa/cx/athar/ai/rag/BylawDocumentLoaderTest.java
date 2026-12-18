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
        String expectedSource = "لوائح وسياسات جمعية تجربة العميل السعودية (مسودة)";

        assertThat(docs).hasSize(8);
        for (int i = 0; i < 8; i++) {
            assertThat(docs.get(i).getMetadata())
                    .containsEntry(BylawDocumentLoader.META_SOURCE, expectedSource)
                    .containsEntry(BylawDocumentLoader.META_ARTICLE, "المادة " + (i + 1))
                    .containsEntry(BylawDocumentLoader.META_FILE, "code-of-conduct.md");
        }
        assertThat(new CitationFormatter().citations(docs.subList(1, 2)))
                .containsExactly("[المصدر: " + expectedSource + " - المادة 2]");
        assertThat(new CitationFormatter().citations(docs.subList(4, 5)))
                .containsExactly("[المصدر: " + expectedSource + " - المادة 5]");
    }

    @Test
    void promptTemplatesObeyStringTemplateBraceRules() throws IOException {
        String ragPrompt = new ClassPathResource("ai/prompts/rag-system-ar.st")
                .getContentAsString(StandardCharsets.UTF_8);
        assertThat(ragPrompt).contains("{context}");
        assertThat(ragPrompt.replace("{context}", "")).doesNotContain("{", "}");

        String staffPrompt = new ClassPathResource("ai/prompts/staff-command-ar.st")
                .getContentAsString(StandardCharsets.UTF_8);
        assertThat(staffPrompt).doesNotContain("{", "}");
        assertThat(ragPrompt).contains("pr@cxa.sa").doesNotContain("Care@cxa.sa");
    }

    @Test
    void loadsCxaFaqDocumentWithoutLegacyEmail() throws IOException {
        String md = new ClassPathResource("ai/bylaws/cxa-faq.md")
                .getContentAsString(StandardCharsets.UTF_8);
        assertThat(md).contains("pr@cxa.sa").doesNotContain("Care@cxa.sa");

        List<Document> docs = BylawDocumentLoader.parse("cxa-faq.md", md);
        assertThat(docs).hasSize(7);
        assertThat(docs.getFirst().getMetadata())
                .containsEntry(BylawDocumentLoader.META_ARTICLE, "المادة 1");
    }

    @Test
    void skipsReadmeWhenIndexingClasspathBylaws() {
        var props = new sa.cx.athar.ai.config.ModelClientProperties(
                true, 0.68, new sa.cx.athar.ai.config.ModelClientProperties.Rag("classpath:ai/bylaws/*.md", 4),
                new sa.cx.athar.ai.config.ModelClientProperties.Groq("", "", ""), null);
        BylawDocumentLoader loader = new BylawDocumentLoader(
                new org.springframework.core.io.support.PathMatchingResourcePatternResolver(), null, props);
        loader.reindex();
        assertThat(loader.summaries()).isNotEmpty();
        assertThat(loader.summaries()).noneMatch(s -> s.file().equalsIgnoreCase("README.md"));
    }
}
