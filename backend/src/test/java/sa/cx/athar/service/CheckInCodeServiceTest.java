package sa.cx.athar.service;

import org.junit.jupiter.api.Test;
import sa.cx.athar.model.Activity;

import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CheckInCodeServiceTest {

    private static final UUID ACTIVITY_A = UUID.fromString("00000000-0000-0000-0000-000000000007");
    private static final UUID ACTIVITY_B = UUID.fromString("00000000-0000-0000-0000-000000000008");

    private final CheckInCodeService codes = new CheckInCodeService(new byte[32]);
    private final Instant now = Instant.parse("2026-11-20T18:00:10Z");

    @Test
    void ensureToken_assignsOnceAndStaysPermanent() {
        Activity a = new Activity();
        assertThat(CheckInCodeService.ensureToken(a)).isTrue();
        String first = a.getCheckinToken();
        assertThat(first).isNotBlank();
        assertThat(CheckInCodeService.ensureToken(a)).isFalse();
        assertThat(a.getCheckinToken()).isEqualTo(first);
    }

    @Test
    void matches_acceptsExactTokenAndRejectsOthers() {
        String token = CheckInCodeService.generateToken();
        assertThat(CheckInCodeService.matches(token, token)).isTrue();
        assertThat(CheckInCodeService.matches(token, " " + token + " ")).isTrue();
        assertThat(CheckInCodeService.matches(token, token + "x")).isFalse();
        assertThat(CheckInCodeService.matches(token, "")).isFalse();
        assertThat(CheckInCodeService.matches(token, null)).isFalse();
        assertThat(CheckInCodeService.matches(null, token)).isFalse();
    }

    @Test
    void current_isStaticAcrossTimeAndDistinctPerActivity() {
        CheckInCodeService.Code c1 = codes.current(ACTIVITY_A, now);
        CheckInCodeService.Code c2 = codes.current(ACTIVITY_A, now.plus(Duration.ofHours(5)));
        assertThat(c1.token()).isEqualTo(c2.token());
        assertThat(c1.expiresAt()).isNull();
        assertThat(codes.isValid(ACTIVITY_A, c1.token(), now.plus(Duration.ofDays(30)))).isTrue();
        assertThat(codes.isValid(ACTIVITY_B, c1.token(), now)).isFalse();
    }

    @Test
    void selfCheckInIsOpenAroundTheStartTimeOnly() {
        Instant start = Instant.parse("2026-11-20T18:00:00Z");
        assertThat(CheckInCodeService.isOpen(start, start.minus(Duration.ofHours(2)))).isTrue();
        assertThat(CheckInCodeService.isOpen(start, start.minus(Duration.ofHours(3)))).isFalse();
        assertThat(CheckInCodeService.isOpen(start, start.plus(Duration.ofHours(12)))).isTrue();
        assertThat(CheckInCodeService.isOpen(start, start.plus(Duration.ofHours(13)))).isFalse();
    }

    @Test
    void weakOrMalformedSharedKeysStopStartUp() {
        assertThatThrownBy(() -> CheckInCodeService.keyFrom(Base64.getEncoder().encodeToString(new byte[16])))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CheckInCodeService.keyFrom("not base64!"))
                .isInstanceOf(IllegalStateException.class);
    }
}
