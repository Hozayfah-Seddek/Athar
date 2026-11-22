package sa.cx.athar.service;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.time.Instant;

import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CheckInCodeServiceTest {

    private final CheckInCodeService codes = new CheckInCodeService(new byte[32]);
    private final Instant now = Instant.parse("2026-11-20T18:00:10Z");

    @Test
    void codeOnScreenAndThePreviousOneAreAccepted() {
        String shown = codes.current(7, now).token();
        assertThat(codes.isValid(7, shown, now)).isTrue();
        // The screen changed a moment ago: the member scanned the code that was just replaced.
        assertThat(codes.isValid(7, shown, now.plus(CheckInCodeService.ROTATION))).isTrue();
        // A signed-out member scanned, signed in, and came back to the same link a minute and a half later.
        assertThat(codes.isValid(7, shown, now.plus(CheckInCodeService.ROTATION.multipliedBy(3)))).isTrue();
    }

    @Test
    void oldPhotosOtherActivitiesAndGarbageAreRejected() {
        String shown = codes.current(7, now).token();
        assertThat(codes.isValid(7, shown, now.plus(CheckInCodeService.ROTATION.multipliedBy(5)))).isFalse();
        assertThat(codes.isValid(8, shown, now)).isFalse();
        assertThat(codes.isValid(7, shown + "x", now)).isFalse();
        assertThat(codes.isValid(7, "", now)).isFalse();
        assertThat(codes.isValid(7, null, now)).isFalse();
        // A different server key (e.g. another environment) never produces the same code.
        assertThat(new CheckInCodeService(new byte[] {1}).isValid(7, shown, now)).isFalse();
    }

    @Test
    void codeExpiresAtTheEndOfItsSlot() {
        assertThat(codes.current(7, now).expiresAt()).isEqualTo(Instant.parse("2026-11-20T18:00:30Z"));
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
    void instancesSharingTheConfiguredKeyAcceptEachOthersCodes() {
        String shared = Base64.getEncoder().encodeToString(new byte[32]);
        CheckInCodeService a = new CheckInCodeService(shared);
        CheckInCodeService b = new CheckInCodeService(shared);
        assertThat(b.isValid(7, a.current(7, now).token(), now)).isTrue();
        // Without a shared key every instance has its own random key.
        assertThat(new CheckInCodeService("").isValid(7, new CheckInCodeService("").current(7, now).token(), now)).isFalse();
    }

    @Test
    void weakOrMalformedSharedKeysStopStartUp() {
        assertThatThrownBy(() -> CheckInCodeService.keyFrom(Base64.getEncoder().encodeToString(new byte[16])))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CheckInCodeService.keyFrom("not base64!"))
                .isInstanceOf(IllegalStateException.class);
    }
}
