package sa.cx.athar.dto;

import sa.cx.athar.model.NewsArticle;

import java.time.Instant;
import java.util.UUID;

/** Public & editorial news projection (Zero-PII: exposes author display name only). */
public record NewsArticleDTO(UUID id,
                             String slug,
                             String titleAr,
                             String summaryAr,
                             String bodyMd,
                             String category,
                             boolean published,
                             Instant publishedAt,
                             String authorNameAr,
                             Instant createdAt) {

    public static NewsArticleDTO of(NewsArticle a) {
        return new NewsArticleDTO(
                a.getId(),
                a.getSlug(),
                a.getTitleAr(),
                a.getSummaryAr(),
                a.getBodyMd(),
                a.getCategory(),
                a.isPublished(),
                a.getPublishedAt(),
                a.getAuthor() != null ? a.getAuthor().getFullNameAr() : "فريق التحرير",
                a.getCreatedAt());
    }
}
