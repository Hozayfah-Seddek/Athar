package sa.cx.athar.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import sa.cx.athar.dto.NewsArticleDTO;
import sa.cx.athar.dto.NewsArticleInput;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.NewsArticle;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.NewsArticleRepository;

import java.util.NoSuchElementException;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class NewsServiceTest {

    private NewsArticleRepository articles;
    private MemberRepository members;
    private NewsService service;

    @BeforeEach
    void setUp() {
        articles = mock(NewsArticleRepository.class);
        members = mock(MemberRepository.class);
        service = new NewsService(articles, members);
        when(articles.save(any(NewsArticle.class))).thenAnswer(inv -> {
            NewsArticle a = inv.getArgument(0);
            if (a.getId() == null) a.setId(Fixtures.id(10));
            return a;
        });
    }

    @Test
    void create_generatesSlugWhenBlank_setsPublishedAtAndRejectsDuplicates() {
        Member staff = new Member();
        staff.setFullNameAr("مشرف التحرير");
        when(members.findByEmailIgnoreCase("staff@athar.cx.sa")).thenReturn(Optional.of(staff));

        NewsArticleDTO created = service.create(new NewsArticleInput(
                "", "انطلاق برنامج الإرشاد", "ملخص الخبر", "تفاصيل البرنامج", null, true), "staff@athar.cx.sa");

        assertThat(created.slug()).startsWith("news-");
        assertThat(created.category()).isEqualTo("أخبار الجمعية");
        assertThat(created.published()).isTrue();
        assertThat(created.publishedAt()).isNotNull();
        assertThat(created.authorNameAr()).isEqualTo("مشرف التحرير");

        when(articles.existsBySlug("taken-slug")).thenReturn(true);
        assertThatThrownBy(() -> service.create(new NewsArticleInput(
                "taken-slug", "عنوان", null, "محتوى", "فعاليات", false), "staff@athar.cx.sa"))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void getPublishedBySlug_hidesDraftArticles() {
        when(articles.findBySlugAndPublishedTrue("draft-slug")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.getPublishedBySlug("draft-slug"))
                .isInstanceOf(NoSuchElementException.class);
    }

    @Test
    void update_andDelete_handleMissingArticles() {
        UUID missingId = Fixtures.id(404);
        when(articles.findById(missingId)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.update(missingId, new NewsArticleInput(
                "slug", "عنوان", null, "محتوى", "أخبار", true)))
                .isInstanceOf(NoSuchElementException.class);

        when(articles.existsById(missingId)).thenReturn(false);
        assertThatThrownBy(() -> service.delete(missingId))
                .isInstanceOf(NoSuchElementException.class);
    }
}
