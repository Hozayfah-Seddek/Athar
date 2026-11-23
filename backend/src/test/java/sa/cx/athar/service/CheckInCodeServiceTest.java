package sa.cx.athar.service;

import org.junit.jupiter.api.Test;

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
    void codeOnScreenAndThePreviousOneAreAccepted() {
        String shown = codes.current(ACTIVITY_A, now).token();
        assertThat(codes.isValid(ACTIVITY_A, shown, now)).isTrue();
        // The screen changed a moment ago: the member scanned the code that was just replaced.
        assertThat(codes.isValid(ACTIVITY_A, shown, now.plus(CheckInCodeService.ROTATION))).isTrue();
        // A signed-out member scanned, signed in, and came back to the same link a minute and a half later.
        assertThat(codes.isValid(ACTIVITY_A, shown, now.plus(CheckInCodeService.ROTATION.multipliedBy(3)))).isTrue();
    }

    @Test
    void oldPhotosOtherActivitiesAndGarbageAreRejected() {
        String shown = codes.current(ACTIVITY_A, now).token();
        assertThat(codes.isValid(ACTIVITY_A, shown, now.plus(CheckInCodeService.ROTATION.multipliedBy(5)))).isFalse();
        assertThat(codes.isValid(ACTIVITY_B, shown, now)).isFalse();
        assertThat(codes.isValid(ACTIVITY_A, shown + "x", now)).isFalse();
        assertThat(codes.isValid(ACTIVITY_A, "", now)).isFalse();
        assertThat(codes.isValid(ACTIVITY_A, null, now)).isFalse();
        // A different server key (e.g. another environment) never produces the same code.
        assertThat(new CheckInCodeService(new byte[] {1}).isValid(ACTIVITY_A, shown, now)).isFalse();
    }

    @Test
    void codeExpiresAtTheEndOfItsSlot() {
        assertThat(codes.current(ACTIVITY_A, now).expiresAt()).isEqualTo(Instant.parse("2026-11-20T18:00:30Z"));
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
        assertThat(b.isValid(ACTIVITY_A, a.current(ACTIVITY_A, now).token(), now)).isTrue();
        // Without a shared key every instance has its own random key.
        assertThat(new CheckInCodeService("").isValid(ACTIVITY_A, new CheckInCodeService("").current(ACTIVITY_A, now).token(), now)).isFalse();
    }

    @Test
    void weakOrMalformedSharedKeysStopStartUp() {
        assertThatThrownBy(() -> CheckInCodeService.keyFrom(Base64.getEncoder().encodeToString(new byte[16])))
                .isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> CheckInCodeService.keyFrom("not base64!"))
                .isInstanceOf(IllegalStateException.class);
    }
}
