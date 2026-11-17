package sa.cx.athar.config;

import jakarta.validation.constraints.NotBlank;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** Configuration for Tap Payments gateway integration. Fails fast at boot if live mode lacks a secret key. */
@Validated
@ConfigurationProperties("athar.payment.tap")
public record TapProperties(
        boolean mockMode,
        String secretKey,
        @NotBlank String baseUrl,
        @NotBlank String publicBaseUrl,
        @NotBlank String sourceId) {

    public TapProperties {
        if (!mockMode && (secretKey == null || secretKey.isBlank())) {
            throw new IllegalStateException("TAP_SECRET_KEY required when athar.payment.tap.mock-mode=false");
        }
    }

    @Override
    public String toString() {
        return "TapProperties[mockMode=" + mockMode
                + ", secretKey=" + (secretKey == null || secretKey.isBlank() ? "<empty>" : "[REDACTED]")
                + ", baseUrl=" + baseUrl
                + ", publicBaseUrl=" + publicBaseUrl
                + ", sourceId=" + sourceId + "]";
    }
}
