package sa.cx.athar.service;

import org.junit.jupiter.api.Test;
import org.springframework.web.client.RestClient;
import sa.cx.athar.config.BufferProperties;
import sa.cx.athar.model.Member;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

class BufferClientTest {

    @Test
    void mockMode_returnsSimulatedPostIdWithoutCallingHttp_andDeduplicatesRetries() {
        RestClient http = mock(RestClient.class);
        BufferProperties props = new BufferProperties(true, "", "https://api.buffer.com", List.of("ch-1"), "https://athar.sa/");
        BufferClient client = new BufferClient(http, props);

        UUID token = UUID.fromString("11111111-2222-3333-4444-555555555555");
        assertThat(client.buildPublicCardUrl(token))
                .isEqualTo("https://athar.sa/api/public/welcome-cards/11111111-2222-3333-4444-555555555555.png");
        assertThat(client.buildPublicCardUrl(null)).isNull();

        Member m = Fixtures.member(1, Member.Status.ACTIVE, Fixtures.tier("AMBASSADOR", 75000));
        String caption = client.buildWelcomeCaption(m);
        assertThat(caption).contains(m.getFullNameAr()).contains("#CXA");

        BufferClient.PublishResult result = client.publishWelcomePost(caption, client.buildPublicCardUrl(token));
        assertThat(result.mocked()).isTrue();
        assertThat(result.isComplete()).isTrue();
        assertThat(result.postIds()).hasSize(1).allSatisfy(id -> assertThat(id).startsWith("mock-buffer-"));

        // Retry with existing stored ID returns same ID without creating another
        BufferClient.PublishResult retry = client.publishWelcomePost(caption, null, result.postIdsByChannel());
        assertThat(retry.postIds()).isEqualTo(result.postIds());
        verifyNoInteractions(http);
    }

    @Test
    void liveMode_rejectsIncompleteConfiguration_andSkipsAlreadyPublishedChannels() {
        RestClient http = mock(RestClient.class);
        BufferProperties missingToken = new BufferProperties(false, "", "https://api.buffer.com", List.of("ch-1"), "https://athar.sa");
        assertThatThrownBy(() -> new BufferClient(http, missingToken).publishWelcomePost("hi", null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("BUFFER_ACCESS_TOKEN");

        BufferProperties configured = new BufferProperties(false, "tok", "https://api.buffer.com", List.of("ch-1"), "https://athar.sa");
        BufferClient.PublishResult skipped = new BufferClient(http, configured)
                .publishWelcomePost("hi", null, Map.of("ch-1", "post-already-sent"));
        assertThat(skipped.isComplete()).isTrue();
        assertThat(skipped.postIdsByChannel()).containsEntry("ch-1", "post-already-sent");
        verifyNoInteractions(http);

        String serialized = BufferClient.serializePostIds(Map.of("ch-1", "p1", "ch-2", "p2"));
        assertThat(BufferClient.parseStoredPostIds(serialized))
                .containsEntry("ch-1", "p1")
                .containsEntry("ch-2", "p2");
    }
}
