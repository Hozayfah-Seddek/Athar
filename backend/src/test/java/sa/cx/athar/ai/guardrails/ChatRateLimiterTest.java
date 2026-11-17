package sa.cx.athar.ai.guardrails;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

class ChatRateLimiterTest {

    private MutableClock testClock;
    private ChatRateLimiter rateLimiter;

    private static class MutableClock extends Clock {
        private final AtomicLong millis = new AtomicLong(1_000_000L);
        private final ZoneId zone = ZoneId.of("UTC");

        void advanceMillis(long delta) {
            millis.addAndGet(delta);
        }

        @Override
        public ZoneId getZone() { return zone; }
        @Override
        public Clock withZone(ZoneId zone) { return this; }
        @Override
        public Instant instant() { return Instant.ofEpochMilli(millis.get()); }
        @Override
        public long millis() { return millis.get(); }
    }

    @BeforeEach
    void setUp() {
        testClock = new MutableClock();
        // 3 requests allowed per 1000ms window
        rateLimiter = new ChatRateLimiter(3, 1000, testClock);
    }

    @Test
    void tryAcquire_shouldAllowWithinLimitAndBlockWhenExceededAtFixedTime() {
        String clientIp = "192.168.1.10";

        assertThat(rateLimiter.tryAcquire(clientIp)).isTrue();
        assertThat(rateLimiter.tryAcquire(clientIp)).isTrue();
        assertThat(rateLimiter.tryAcquire(clientIp)).isTrue();
        // 4th request at the exact same instant is blocked
        assertThat(rateLimiter.tryAcquire(clientIp)).isFalse();
    }

    @Test
    void tryAcquire_shouldIsolateDifferentClients() {
        assertThat(rateLimiter.tryAcquire("10.0.0.1")).isTrue();
        assertThat(rateLimiter.tryAcquire("10.0.0.1")).isTrue();
        assertThat(rateLimiter.tryAcquire("10.0.0.1")).isTrue();
        assertThat(rateLimiter.tryAcquire("10.0.0.1")).isFalse();

        // Separate client is not affected
        assertThat(rateLimiter.tryAcquire("10.0.0.2")).isTrue();
    }

    @Test
    void pruneExpiredEntries_shouldEvictInactiveClientsWhenWindowAdvances() {
        String clientInactive = "10.0.0.5";
        rateLimiter.tryAcquire(clientInactive);
        assertThat(rateLimiter.getTrackedClientCount()).isEqualTo(1);

        // Advance time explicitly past window (1000ms) without Thread.sleep
        testClock.advanceMillis(1500);

        // Add a new active client; inactive client entry should be evicted during cleanup
        String clientActive = "10.0.0.6";
        rateLimiter.tryAcquire(clientActive);

        assertThat(rateLimiter.getTrackedClientCount()).isEqualTo(1);
        assertThat(rateLimiter.tryAcquire(clientActive)).isTrue();
    }

    @Test
    void reset_shouldClearHistory() {
        String clientIp = "10.0.0.3";
        rateLimiter.tryAcquire(clientIp);
        rateLimiter.tryAcquire(clientIp);
        rateLimiter.tryAcquire(clientIp);
        assertThat(rateLimiter.tryAcquire(clientIp)).isFalse();

        rateLimiter.reset();
        assertThat(rateLimiter.tryAcquire(clientIp)).isTrue();
    }
}
