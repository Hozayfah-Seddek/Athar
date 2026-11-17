package sa.cx.athar.controller;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ActivityCheckInNormaliseTest {

    @Test
    void acceptsTypedScannedAndLowerCaseNumbers() {
        assertThat(ActivityController.normalise(" ath-00001001 ")).isEqualTo("ATH-00001001");
        assertThat(ActivityController.normalise("https://athar.cx.sa/verify/ATH-00001001")).isEqualTo("ATH-00001001");
    }

    @Test
    void rejectsAnythingElse() {
        assertThatThrownBy(() -> ActivityController.normalise("1001")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void likePatternMatchesEverythingWhenBlank() {
        assertThat(AdminController.likePattern(null)).isEqualTo("%");
        assertThat(AdminController.likePattern("  ")).isEqualTo("%");
        assertThat(AdminController.likePattern(" Sara ")).isEqualTo("%sara%");
    }
}
