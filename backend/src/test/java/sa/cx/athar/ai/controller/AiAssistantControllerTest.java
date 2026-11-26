package sa.cx.athar.ai.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import sa.cx.athar.ai.dto.ChatRequestDTO;
import sa.cx.athar.ai.dto.ChatResponseDTO;
import sa.cx.athar.ai.guardrails.ChatRateLimiter;
import sa.cx.athar.ai.rag.BylawDocumentLoader;
import sa.cx.athar.ai.skill.SkillDispatcher;

import java.time.Clock;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AiAssistantControllerTest {

    @Mock
    private SkillDispatcher dispatcher;
    @Mock
    private BylawDocumentLoader bylaws;
    @Mock
    private HttpServletRequest request;

    private ChatRateLimiter rateLimiter;
    private AiAssistantController controller;

    @BeforeEach
    void setUp() {
        rateLimiter = new ChatRateLimiter(2, 60_000, Clock.systemUTC());
        controller = new AiAssistantController(dispatcher, bylaws, rateLimiter);
    }

    @Test
    void chat_shouldResolveClientIpFromXForwardedForWhenBehindTrustedProxy() {
        when(request.getRemoteAddr()).thenReturn("127.0.0.1"); // trusted proxy

        when(dispatcher.dispatch(any(), any(), any(), any())).thenReturn(
                new ChatResponseDTO("ok", List.of(), "INFORMATIONAL", "LEGAL", null));

        // Request 1: Spoofed prefix 1.1.1.1, real client 203.0.113.195
        when(request.getHeader("X-Forwarded-For")).thenReturn("1.1.1.1, 203.0.113.195");
        controller.chat(new ChatRequestDTO("test 1"), null, request);

        // Request 2: Different spoofed prefix 2.2.2.2, same real client 203.0.113.195
        when(request.getHeader("X-Forwarded-For")).thenReturn("2.2.2.2, 203.0.113.195");
        controller.chat(new ChatRequestDTO("test 2"), null, request);

        // Request 3: Third spoofed prefix 3.3.3.3, same real client 203.0.113.195 -> must exceed limit of 2 and receive 429
        when(request.getHeader("X-Forwarded-For")).thenReturn("3.3.3.3, 203.0.113.195");
        ChatRequestDTO test3 = new ChatRequestDTO("test 3");
        assertThatThrownBy(() -> controller.chat(test3, null, request))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));

        // Conclusively proves all 3 requests mapped to 203.0.113.195 rather than spoofed prefixes
        assertThat(rateLimiter.getTrackedClientCount()).isEqualTo(1);

        // Different real client through same proxy must succeed (distinguishing per-client from proxy-wide throttling)
        when(request.getHeader("X-Forwarded-For")).thenReturn("198.51.100.77");
        ChatResponseDTO client2Res = controller.chat(new ChatRequestDTO("from client 2"), null, request);
        assertThat(client2Res.answer()).isEqualTo("ok");
        assertThat(rateLimiter.getTrackedClientCount()).isEqualTo(2);
    }

    @Test
    void chat_shouldHandleCommaOnlyForwardedHeaderWithoutException() {
        when(request.getRemoteAddr()).thenReturn("127.0.0.1");
        when(request.getHeader("X-Forwarded-For")).thenReturn(",,");

        when(dispatcher.dispatch(any(), any(), any(), any())).thenReturn(
                new ChatResponseDTO("ok", List.of(), "INFORMATIONAL", "LEGAL", null));

        // Must not throw ArrayIndexOutOfBoundsException
        ChatResponseDTO res = controller.chat(new ChatRequestDTO("test"), null, request);
        assertThat(res.answer()).isEqualTo("ok");
    }

    @Test
    void chat_shouldRejectWith429WhenRateLimitExceeded() {
        when(request.getRemoteAddr()).thenReturn("198.51.100.5");

        when(dispatcher.dispatch(any(), any(), any(), any())).thenReturn(
                new ChatResponseDTO("ok", List.of(), "INFORMATIONAL", "LEGAL", null));

        controller.chat(new ChatRequestDTO("test 1"), null, request);
        controller.chat(new ChatRequestDTO("test 2"), null, request);

        ChatRequestDTO test3 = new ChatRequestDTO("test 3");
        assertThatThrownBy(() -> controller.chat(test3, null, request))
                .isInstanceOf(ResponseStatusException.class)
                .satisfies(e -> assertThat(((ResponseStatusException) e).getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
    }

    @Test
    void chat_shouldPassRequesterNameSeparatelyFromMessage() {
        when(request.getRemoteAddr()).thenReturn("198.51.100.5");
        when(dispatcher.dispatch(any(), any(), any(), any())).thenReturn(
                new ChatResponseDTO("ok", List.of(), "INFORMATIONAL", "LEGAL", null));

        controller.chat(new ChatRequestDTO("سؤالي عن العضوية", "نورة", "noura@example.sa"), null, request);

        verify(dispatcher).dispatch("سؤالي عن العضوية", null, "نورة", "noura@example.sa");
    }
}
