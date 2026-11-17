package sa.cx.athar;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Architectural Isolation Rule 1:
 * Core application packages (config, controller, dto, model, repository, service, event)
 * must NEVER import or reference sa.cx.athar.ai.* or org.springframework.ai.*.
 * The AI module is strictly downstream and decoupled.
 */
class ArchitectureIsolationTest {

    private static final Set<String> ISOLATED_PACKAGES = Set.of(
            "config", "controller", "dto", "model", "repository", "service", "event"
    );

    static class JavaCommentStripper {
        private boolean inBlockComment = false;
        private boolean inTextBlock = false;

        public String stripCommentsAndLiterals(String line) {
            StringBuilder sb = new StringBuilder();
            int i = 0;
            int len = line.length();

            while (i < len) {
                if (inBlockComment) {
                    i = consumeBlockComment(line, i);
                } else if (inTextBlock) {
                    i = consumeTextBlock(line, i);
                } else {
                    i = consumeCode(line, i, sb);
                }
            }
            return sb.toString().trim();
        }

        private int consumeBlockComment(String line, int i) {
            int end = line.indexOf("*/", i);
            if (end == -1) {
                return line.length();
            }
            inBlockComment = false;
            return end + 2;
        }

        private int consumeTextBlock(String line, int i) {
            int len = line.length();
            while (i < len) {
                char c = line.charAt(i);
                if (c == '\\') {
                    i += 2;
                    continue;
                }
                if (c == '"' && i + 2 < len && line.charAt(i + 1) == '"' && line.charAt(i + 2) == '"') {
                    inTextBlock = false;
                    return i + 3;
                }
                i++;
            }
            return len;
        }

        private int consumeCode(String line, int i, StringBuilder sb) {
            if (line.startsWith("\"\"\"", i)) {
                inTextBlock = true;
                return i + 3;
            }
            if (line.startsWith("/*", i)) {
                inBlockComment = true;
                return i + 2;
            }
            if (line.startsWith("//", i)) {
                return line.length();
            }
            char c = line.charAt(i);
            if (c == '"') {
                return consumeStringLiteral(line, i + 1);
            }
            if (c == '\'') {
                return consumeCharLiteral(line, i + 1);
            }
            sb.append(c);
            return i + 1;
        }

        private int consumeStringLiteral(String line, int i) {
            int len = line.length();
            while (i < len) {
                char c = line.charAt(i);
                if (c == '\\') {
                    i += 2;
                } else if (c == '"') {
                    return i + 1;
                } else {
                    i++;
                }
            }
            return len;
        }

        private int consumeCharLiteral(String line, int i) {
            int len = line.length();
            while (i < len) {
                char c = line.charAt(i);
                if (c == '\\') {
                    i += 2;
                } else if (c == '\'') {
                    return i + 1;
                } else {
                    i++;
                }
            }
            return len;
        }
    }

    static List<String> scanLines(List<String> lines) {
        List<String> violations = new ArrayList<>();
        JavaCommentStripper stripper = new JavaCommentStripper();

        for (int i = 0; i < lines.size(); i++) {
            String line = lines.get(i);
            String active = stripper.stripCommentsAndLiterals(line);
            if (active.contains("sa.cx.athar.ai.") || active.contains("org.springframework.ai.")) {
                violations.add((i + 1) + " -> " + line.trim());
            }
        }
        return violations;
    }

    @Test
    void corePackages_mustNeverImportOrReferenceAiPackages() throws IOException {
        Path basePath = Paths.get("src/main/java/sa/cx/athar");
        if (!Files.exists(basePath)) {
            basePath = Paths.get("backend/src/main/java/sa/cx/athar");
        }
        assertThat(basePath).exists();

        List<String> violations = new ArrayList<>();

        for (String pkg : ISOLATED_PACKAGES) {
            Path pkgPath = basePath.resolve(pkg);
            if (!Files.exists(pkgPath)) continue;

            try (Stream<Path> stream = Files.walk(pkgPath)) {
                stream.filter(Files::isRegularFile)
                        .filter(p -> p.toString().endsWith(".java"))
                        .forEach(file -> {
                            try {
                                List<String> lines = Files.readAllLines(file);
                                List<String> fileViolations = scanLines(lines);
                                for (String v : fileViolations) {
                                    violations.add(file.getFileName() + ":" + v);
                                }
                            } catch (IOException e) {
                                throw new RuntimeException(e);
                            }
                        });
            }
        }

        assertThat(violations)
                .withFailMessage("Architecture Isolation Rule 1 violated! Found unauthorized AI imports or references:\n" + String.join("\n", violations))
                .isEmpty();
    }

    @Test
    void scanLines_shouldDetectOrdinaryStaticAndFullyQualifiedAiReferences() {
        List<String> lines = List.of(
                "import sa.cx.athar.ai.skill.Skill;",
                "import org.springframework.ai.chat.ChatClient;",
                "import static sa.cx.athar.ai.intent.Intent.MEMBER_VERIFICATION;",
                "import static org.springframework.ai.chat.ChatClient.builder;",
                "sa.cx.athar.ai.skill.Skill s = null;",
                "private org.springframework.ai.chat.ChatClient client;",
                "return new sa.cx.athar.ai.dto.ChatResponseDTO();",
                "import java.util.List;",
                "String name = \"Athar CX\";"
        );

        List<String> violations = scanLines(lines);
        assertThat(violations).hasSize(7);
    }

    @Test
    void scanLines_shouldHandleBlockCommentsAndTrailingCodeCorrectly() {
        // 1. Forbidden reference inside block comment (across lines) is ignored
        List<String> insideBlockComment = List.of(
                "/*",
                " * Prohibited reference inside block comment:",
                " * sa.cx.athar.ai.skill.Skill",
                " * org.springframework.ai.chat.ChatClient",
                " */",
                "public class CleanClass {}"
        );
        assertThat(scanLines(insideBlockComment)).isEmpty();

        // 2. Import following a block comment on the exact same line is detected
        List<String> importAfterBlockComment = List.of(
                "/* legal header */ import sa.cx.athar.ai.skill.Skill;"
        );
        List<String> violations = scanLines(importAfterBlockComment);
        assertThat(violations).hasSize(1);
        assertThat(violations.get(0)).contains("import sa.cx.athar.ai.skill.Skill;");

        // 3. Single-line comment is ignored
        List<String> singleLineComment = List.of(
                "// import sa.cx.athar.ai.skill.Skill;"
        );
        assertThat(scanLines(singleLineComment)).isEmpty();
    }

    @Test
    void scanLines_shouldIgnoreCommentDelimitersInsideStringLiteralsAndDetectSubsequentReferences() {
        // String literal contains "/*", followed by a forbidden Skill reference on same line
        List<String> lineWithLiteralDelim = List.of(
                "String prefix = \"/*\"; sa.cx.athar.ai.skill.Skill forbidden = null;"
        );
        List<String> violations = scanLines(lineWithLiteralDelim);
        assertThat(violations).hasSize(1);
        assertThat(violations.get(0)).contains("sa.cx.athar.ai.skill.Skill forbidden");

        // Escaped quotes inside strings do not prematurely terminate string state
        List<String> lineWithEscapedQuotes = List.of(
                "String pattern = \"\\\"/*\\\"\"; sa.cx.athar.ai.skill.Skill target = null;"
        );
        assertThat(scanLines(lineWithEscapedQuotes)).hasSize(1);
    }

    @Test
    void scanLines_shouldHandleEscapedQuotesInsideTextBlocks() {
        // Text block containing escaped triple quotes does not end prematurely;
        // real closing delimiter terminates it and detects forbidden reference on the same line
        List<String> textBlockLines = List.of(
                "String doc = \"\"\"",
                "Escaped: \\\"\\\"\\\" inside text block",
                "\"\"\" sa.cx.athar.ai.skill.Skill forbidden = null;"
        );
        List<String> violations = scanLines(textBlockLines);
        assertThat(violations).hasSize(1);
        assertThat(violations.get(0)).contains("sa.cx.athar.ai.skill.Skill forbidden");
    }
}
