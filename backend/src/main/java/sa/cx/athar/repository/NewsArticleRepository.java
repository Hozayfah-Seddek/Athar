package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.NewsArticle;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface NewsArticleRepository extends JpaRepository<NewsArticle, UUID> {

    @EntityGraph(attributePaths = "author")
    List<NewsArticle> findByPublishedTrueOrderByPublishedAtDescCreatedAtDesc();

    @EntityGraph(attributePaths = "author")
    Optional<NewsArticle> findBySlugAndPublishedTrue(String slug);

    @EntityGraph(attributePaths = "author")
    List<NewsArticle> findAllByOrderByCreatedAtDesc();

    boolean existsBySlug(String slug);

    boolean existsBySlugAndIdNot(String slug, UUID id);
}
