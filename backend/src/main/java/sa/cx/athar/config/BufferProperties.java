package sa.cx.athar.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/** Configuration for Buffer GraphQL API auto-publishing (athar.social.buffer.*). */
@ConfigurationProperties(prefix = "athar.social.buffer")
public record BufferProperties(
        boolean mockMode,
        String accessToken,
        String baseUrl,
        List<String> channelIds,
        String publicBaseUrl) {

    public BufferProperties {
        if (baseUrl == null || baseUrl.isBlank()) {
            baseUrl = "https://api.buffer.com";
        }
        if (channelIds == null) {
            channelIds = List.of();
        }
        if (publicBaseUrl == null || publicBaseUrl.isBlank()) {
            publicBaseUrl = "http://localhost:8080";
        }
    }

    public boolean isConfigured() {
        return !mockMode
                && accessToken != null && !accessToken.isBlank()
                && channelIds.stream().anyMatch(id -> id != null && !id.isBlank());
    }
}
