package sa.cx.athar.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.Base64;
import java.util.UUID;

/**
 * Rotating attendance codes for the QR that staff show at an activity. Members scan it with their
 * own phone, so the code must prove they are in the room: it changes every {@link #ROTATION}, and a
 * photo sent to someone at home stops working within about two minutes. That window is wide enough
 * for a signed-out member to sign in after scanning and come back to the same check-in link.
 *
 * <p>Codes are an HMAC of the activity id and the current time slot. The key comes from the
 * {@code ATHAR_CHECKIN_KEY} environment variable (base64, at least 32 bytes) when the app runs on more
 * than one instance, so a code shown by one instance is accepted by another. Without it each instance
 * makes a random key at start-up: fine for the single-instance setups we ship (docker-compose, Replit),
 * and there is no default secret in the config to leak. A restart only invalidates the QR on screen,
 * which refreshes itself.
 */
@Service
public class CheckInCodeService {

    public static final Duration ROTATION = Duration.ofSeconds(30);
    /** Check-in opens this long before an activity starts... */
    public static final Duration OPENS_BEFORE = Duration.ofHours(2);
    /** ...and closes this long after it starts. */
    public static final Duration CLOSES_AFTER = Duration.ofHours(12);

    private static final Logger LOG = LoggerFactory.getLogger(CheckInCodeService.class);
    private static final int TOKEN_BYTES = 16;
    private static final int MIN_KEY_BYTES = 32;
    /** Codes accepted besides the current one (4 x 30 s): time to scan, sign in and come back. */
    private static final int GRACE_SLOTS = 3;

    private final byte[] key;

    @Autowired
    public CheckInCodeService(@Value("${ATHAR_CHECKIN_KEY:}") String sharedKey) {
        this(keyFrom(sharedKey));
    }

    CheckInCodeService(byte[] key) {
        this.key = key.clone();
    }

    public record Code(String token, Instant expiresAt) {}

    /** The code to show right now for this activity. */
    public Code current(UUID activityId, Instant now) {
        long slot = slot(now);
        return new Code(token(activityId, slot), Instant.ofEpochSecond((slot + 1) * ROTATION.toSeconds()));
    }

    /**
     * True for the current code and the {@link #GRACE_SLOTS} before it, so a member who scans as the
     * screen changes, or who has to sign in first, is still accepted. Compared in constant time.
     */
    public boolean isValid(UUID activityId, String token, Instant now) {
        if (token == null || token.isBlank()) return false;
        byte[] given = token.strip().getBytes(StandardCharsets.US_ASCII);
        long slot = slot(now);
        for (long s = slot; s >= slot - GRACE_SLOTS; s--) {
            if (MessageDigest.isEqual(given, token(activityId, s).getBytes(StandardCharsets.US_ASCII))) return true;
        }
        return false;
    }

    /** Members may check themselves in from {@link #OPENS_BEFORE} before the start to {@link #CLOSES_AFTER} after it. */
    public static boolean isOpen(Instant startsAt, Instant now) {
        return !now.isBefore(startsAt.minus(OPENS_BEFORE)) && !now.isAfter(startsAt.plus(CLOSES_AFTER));
    }

    private static long slot(Instant now) {
        return Math.floorDiv(now.getEpochSecond(), ROTATION.toSeconds());
    }

    private String token(UUID activityId, long slot) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            byte[] digest = mac.doFinal(("checkin:" + activityId + ":" + slot).getBytes(StandardCharsets.US_ASCII));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(Arrays.copyOf(digest, TOKEN_BYTES));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 unavailable", e);
        }
    }

    /** Shared key from the environment, or a random per-instance key when none is set. */
    static byte[] keyFrom(String sharedKey) {
        if (sharedKey == null || sharedKey.isBlank()) {
            LOG.info("ATHAR_CHECKIN_KEY not set: using a per-instance check-in key (single-instance deployments only)");
            byte[] k = new byte[MIN_KEY_BYTES];
            new SecureRandom().nextBytes(k);
            return k;
        }
        byte[] k;
        try {
            k = Base64.getDecoder().decode(sharedKey.strip());
        } catch (IllegalArgumentException e) {
            throw new IllegalStateException("ATHAR_CHECKIN_KEY must be base64", e);
        }
        if (k.length < MIN_KEY_BYTES) {
            throw new IllegalStateException("ATHAR_CHECKIN_KEY must decode to at least " + MIN_KEY_BYTES + " bytes");
        }
        return k;
    }
}
