package sa.cx.athar.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import sa.cx.athar.config.BufferProperties;
import sa.cx.athar.model.Member;
import tools.jackson.databind.JsonNode;

import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Publishes/queues member welcome posts across configured social channels via Buffer's public GraphQL API.
 * Mirrors {@link TapClient}: uses explicit {@code mockMode} for credential-free local testing, and rejects
 * incomplete configuration in live mode. Supports per-channel deduplication/resume so retries never repost
 * to channels that already succeeded.
 */
@Slf4j
@Service
public class BufferClient {

    private static final String CREATE_POST_MUTATION = """
            mutation CreatePost($input: CreatePostInput!) {
              createPost(input: $input) {
                ... on PostActionSuccess {
                  post { id }
                }
                ... on MutationError {
                  message
                }
              }
            }
            """;

    public record PublishResult(
            boolean mocked,
            Map<String, String> postIdsByChannel,
            List<String> failedChannels,
            String error) {

        public List<String> postIds() {
            return List.copyOf(postIdsByChannel.values());
        }

        public boolean isComplete() {
            return failedChannels.isEmpty() && error == null;
        }
    }

    private final RestClient http;
    private final BufferProperties props;

    public BufferClient(@Qualifier("bufferRestClient") RestClient bufferRestClient, BufferProperties props) {
        this.http = bufferRestClient;
        this.props = props;
    }

    public String buildWelcomeCaption(Member member) {
        String name = member.getFullNameAr() != null ? member.getFullNameAr().strip() : "";
        String tier = member.getTier() != null && member.getTier().getNameAr() != null
                ? member.getTier().getNameAr().strip()
                : "الجمعية";
        return "نرحب بعضو الجمعية %s في عضوية %s!\nسعداء بانضمامك إلى مجتمع جمعية تجربة العميل السعودية.\n#تجربة_العميل #CXA"
                .formatted(name, tier);
    }

    public String buildPublicCardUrl(UUID token) {
        if (token == null) return null;
        String base = props.publicBaseUrl().replaceAll("/+$", "");
        return base + "/api/public/welcome-cards/" + token + ".png";
    }

    public PublishResult publishWelcomePost(String text, String imageUrl) {
        return publishWelcomePost(text, imageUrl, Map.of());
    }

    /**
     * Publishes to all configured channels not already present in {@code existingByChannel}.
     * Returns partial successes alongside failed channels so callers can durably persist succeeded IDs
     * before returning an error and retrying only the failed channels.
     */
    public PublishResult publishWelcomePost(String text, String imageUrl, Map<String, String> existingByChannel) {
        Map<String, String> merged = new LinkedHashMap<>(existingByChannel == null ? Map.of() : existingByChannel);
        if (props.mockMode()) {
            if (merged.isEmpty()) {
                String mockId = "mock-buffer-" + UUID.randomUUID().toString().substring(0, 8);
                merged.put("mock", mockId);
                log.info("[Buffer MOCK] Queued welcome post {} (hasImage={}): {}", mockId, imageUrl != null, text);
            }
            return new PublishResult(true, Collections.unmodifiableMap(merged), List.of(), null);
        }

        if (!props.isConfigured()) {
            throw new IllegalStateException(
                    "Buffer live mode is enabled (ATHAR_MOCK_BUFFER=false), but BUFFER_ACCESS_TOKEN or BUFFER_CHANNEL_IDS is missing.");
        }

        Set<String> alreadyDone = merged.keySet();
        List<String> failed = new ArrayList<>();
        List<String> errors = new ArrayList<>();

        for (String rawChannel : props.channelIds()) {
            String channelId = rawChannel == null ? "" : rawChannel.strip();
            if (channelId.isEmpty() || alreadyDone.contains(channelId)) {
                continue;
            }

            Map<String, Object> input = new LinkedHashMap<>();
            input.put("channelId", channelId);
            input.put("text", text);
            input.put("schedulingType", "automatic");
            input.put("mode", "addToQueue");
            if (imageUrl != null && !imageUrl.isBlank()) {
                input.put("assets", List.of(Map.of("image", Map.of("url", imageUrl))));
            }

            try {
                JsonNode body = http.post()
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + props.accessToken())
                        .contentType(MediaType.APPLICATION_JSON)
                        .body(Map.of(
                                "query", CREATE_POST_MUTATION,
                                "variables", Map.of("input", input)))
                        .retrieve()
                        .body(JsonNode.class);

                JsonNode createPost = body != null ? body.path("data").path("createPost") : null;
                String postId = createPost != null ? createPost.path("post").path("id").asString(null) : null;
                if (postId != null && !postId.isBlank()) {
                    merged.put(channelId, postId);
                    continue;
                }
                String errMsg = createPost != null ? createPost.path("message").asString(null) : null;
                if (errMsg == null && body != null && body.has("errors")) {
                    errMsg = body.path("errors").toString();
                }
                failed.add(channelId);
                errors.add(channelId + ": " + (errMsg != null ? errMsg : "unknown error"));
            } catch (RestClientException e) {
                failed.add(channelId);
                errors.add(channelId + ": " + e.getMessage());
            }
        }

        String combinedError = errors.isEmpty()
                ? null
                : "Buffer API failed for channel(s): " + String.join("; ", errors);
        return new PublishResult(false, Collections.unmodifiableMap(merged), List.copyOf(failed), combinedError);
    }

    /** Parses stored {@code channelId=postId,channelId2=postId2} (and legacy plain comma-separated IDs). */
    public static Map<String, String> parseStoredPostIds(String raw) {
        Map<String, String> out = new LinkedHashMap<>();
        if (raw == null || raw.isBlank()) return out;
        int legacyIdx = 0;
        for (String part : raw.split(",")) {
            String trimmed = part.strip();
            if (trimmed.isEmpty()) continue;
            int eq = trimmed.indexOf('=');
            if (eq > 0 && eq < trimmed.length() - 1) {
                out.put(trimmed.substring(0, eq).strip(), trimmed.substring(eq + 1).strip());
            } else {
                out.put("legacy-" + (legacyIdx++), trimmed);
            }
        }
        return out;
    }

    public static String serializePostIds(Map<String, String> byChannel) {
        if (byChannel == null || byChannel.isEmpty()) return null;
        return byChannel.entrySet().stream()
                .map(e -> e.getKey() + "=" + e.getValue())
                .reduce((a, b) -> a + "," + b)
                .orElse(null);
    }
}
