package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** News and editorial announcement stored in {@code news_article} (V13). */
@Entity
@Table(name = "news_article")
@Getter
@Setter
@NoArgsConstructor
public class NewsArticle {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(nullable = false, unique = true, length = 160)
    private String slug;

    @Column(name = "title_ar", nullable = false, length = 250)
    private String titleAr;

    @Column(name = "summary_ar")
    private String summaryAr;

    @Column(name = "body_md", nullable = false)
    private String bodyMd;

    @Column(nullable = false, length = 80)
    private String category = "أخبار الجمعية";

    @Column(name = "is_published", nullable = false)
    private boolean published;

    @Column(name = "published_at")
    private Instant publishedAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "author_member_id")
    private Member author;

    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;
}
