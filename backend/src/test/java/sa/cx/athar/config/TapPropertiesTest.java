package sa.cx.athar.config;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TapPropertiesTest {

    private static TapProperties props(boolean mock, String key) {
        return new TapProperties(mock, key, "https://api.tap.company/v2", "https://athar.example", "src_all");
    }

    @Test
    void liveModeWithoutSecretKeyFailsFast() {
        assertThatThrownBy(() -> props(false, null)).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("TAP_SECRET_KEY");
        assertThatThrownBy(() -> props(false, "")).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> props(false, "   ")).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void mockModeNeedsNoKey() {
        assertThat(props(true, "").mockMode()).isTrue();
        assertThat(props(true, null).secretKey()).isNull();
    }

    @Test
    void liveModeAcceptsKey() {
        assertThat(props(false, "sk_test_x").secretKey()).isEqualTo("sk_test_x");
    }

    @Test
    void toStringNeverLeaksTheSecretKey() {
        assertThat(props(false, "sk_live_SUPERSECRET").toString()).doesNotContain("SUPERSECRET");
    }
}
