package sa.cx.athar.ai.guardrails;

import org.springframework.stereotype.Component;
import sa.cx.athar.ai.config.ConditionalOnAiEnabled;

import java.time.Clock;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * In-memory sliding-window rate limiter for AI chat endpoints to protect cloud LLM quota.
 */
@Component
@ConditionalOnAiEnabled
public class ChatRateLimiter {

    private final int maxRequestsPerWindow;
    private final long windowMillis;
    private final Clock clock;
    private final Map<String, Deque<Long>> requestHistory = new ConcurrentHashMap<>();
    private long lastEvictionTime = 0;

    public ChatRateLimiter() {
        this(15, 60_000, Clock.systemUTC());
    }

    public ChatRateLimiter(int maxRequestsPerWindow, long windowMillis) {
        this(maxRequestsPerWindow, windowMillis, Clock.systemUTC());
    }

    public ChatRateLimiter(int maxRequestsPerWindow, long windowMillis, Clock clock) {
        this.maxRequestsPerWindow = maxRequestsPerWindow;
        this.windowMillis = windowMillis;
        this.clock = clock != null ? clock : Clock.systemUTC();
    }

    public synchronized boolean tryAcquire(String clientKey) {
        if (clientKey == null || clientKey.isBlank()) {
            clientKey = "anonymous";
        }
        long now = clock.millis();
        long windowStart = now - windowMillis;

        // Throttle full-map scan to at most once per window interval to preserve O(1) per-request admission latency
        if (now - lastEvictionTime >= windowMillis) {
            evictExpiredClients(windowStart);
            lastEvictionTime = now;
        }

        Deque<Long> timestamps = requestHistory.computeIfAbsent(clientKey, k -> new ArrayDeque<>());

        while (!timestamps.isEmpty() && timestamps.peekFirst() < windowStart) {
            timestamps.pollFirst();
        }

        if (timestamps.size() >= maxRequestsPerWindow) {
            return false;
        }

        timestamps.addLast(now);
        return true;
    }

    public synchronized void pruneExpiredEntries() {
        long windowStart = clock.millis() - windowMillis;
        evictExpiredClients(windowStart);
    }

    private void evictExpiredClients(long windowStart) {
        requestHistory.entrySet().removeIf(entry -> {
            Deque<Long> queue = entry.getValue();
            while (!queue.isEmpty() && queue.peekFirst() < windowStart) {
                queue.pollFirst();
            }
            return queue.isEmpty();
        });
    }

    public synchronized int getTrackedClientCount() {
        return requestHistory.size();
    }

    public void reset() {
        requestHistory.clear();
        lastEvictionTime = 0;
    }
}
