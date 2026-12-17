package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.dto.NewsArticleDTO;
import sa.cx.athar.dto.NewsArticleInput;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.NewsArticle;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.NewsArticleRepository;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.NoSuchElementException;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NewsService {

    private static final String DEFAULT_CATEGORY = "أخبار الجمعية";

    private final NewsArticleRepository articles;
    private final MemberRepository members;

    @Transactional(readOnly = true)
    public List<NewsArticleDTO> listPublished() {
        return articles.findByPublishedTrueOrderByPublishedAtDescCreatedAtDesc().stream()
                .map(NewsArticleDTO::of)
                .toList();
    }

    @Transactional(readOnly = true)
    public NewsArticleDTO getPublishedBySlug(String slug) {
        return articles.findBySlugAndPublishedTrue(slug.strip().toLowerCase(Locale.ROOT))
                .map(NewsArticleDTO::of)
                .orElseThrow(() -> new NoSuchElementException("Article not found"));
    }

    @Transactional(readOnly = true)
    public List<NewsArticleDTO> listAllAdmin() {
        return articles.findAllByOrderByCreatedAtDesc().stream()
                .map(NewsArticleDTO::of)
                .toList();
    }

    @Transactional
    public NewsArticleDTO create(NewsArticleInput req, String authorEmail) {
        String slug = resolveSlug(req.slug());
        if (articles.existsBySlug(slug)) {
            throw new IllegalStateException("Slug already exists: " + slug);
        }
        Member author = authorEmail == null ? null : members.findByEmailIgnoreCase(authorEmail).orElse(null);

        NewsArticle article = new NewsArticle();
        applyFields(article, slug, req);
        article.setAuthor(author);
        return NewsArticleDTO.of(articles.save(article));
    }

    @Transactional
    public NewsArticleDTO update(UUID id, NewsArticleInput req) {
        NewsArticle article = articles.findById(id).orElseThrow();
        String slug = (req.slug() == null || req.slug().isBlank())
                ? article.getSlug()
                : req.slug().strip().toLowerCase(Locale.ROOT);
        if (articles.existsBySlugAndIdNot(slug, id)) {
            throw new IllegalStateException("Slug already exists: " + slug);
        }
        applyFields(article, slug, req);
        return NewsArticleDTO.of(article);
    }

    @Transactional
    public void delete(UUID id) {
        if (!articles.existsById(id)) {
            throw new NoSuchElementException("Article not found");
        }
        articles.deleteById(id);
    }

    private static void applyFields(NewsArticle article, String slug, NewsArticleInput req) {
        article.setSlug(slug);
        article.setTitleAr(req.titleAr().strip());
        article.setSummaryAr(req.summaryAr() == null || req.summaryAr().isBlank() ? null : req.summaryAr().strip());
        article.setBodyMd(req.bodyMd().strip());
        article.setCategory(req.category() == null || req.category().isBlank()
                ? DEFAULT_CATEGORY
                : req.category().strip());
        article.setPublished(req.published());
        if (req.published() && article.getPublishedAt() == null) {
            article.setPublishedAt(Instant.now());
        }
    }

    private static String resolveSlug(String rawSlug) {
        if (rawSlug != null && !rawSlug.isBlank()) {
            return rawSlug.strip().toLowerCase(Locale.ROOT);
        }
        return "news-" + Instant.now().getEpochSecond() + "-" + UUID.randomUUID().toString().substring(0, 6);
    }
}
