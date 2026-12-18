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
import sa.cx.athar.model.Activity;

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
    private static final SecureRandom RNG = new SecureRandom();
    private static final int TOKEN_BYTES = 16;
    private static final int MIN_KEY_BYTES = 32;

    private final byte[] key;

    @Autowired
    public CheckInCodeService(@Value("${ATHAR_CHECKIN_KEY:}") String sharedKey) {
        this(keyFrom(sharedKey));
    }

    CheckInCodeService(byte[] key) {
        this.key = key.clone();
    }

    public record Code(String token, Instant expiresAt) {}

    public static String generateToken() {
        byte[] bytes = new byte[TOKEN_BYTES];
        RNG.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    /** Assigns a permanent token if the activity does not have one yet. Returns true when updated. */
    public static boolean ensureToken(Activity activity) {
        if (activity.getCheckinToken() != null && !activity.getCheckinToken().isBlank()) return false;
        activity.setCheckinToken(generateToken());
        return true;
    }

    /** Constant-time check for a static per-activity token. */
    public static boolean matches(String expected, String given) {
        if (expected == null || expected.isBlank() || given == null || given.isBlank()) return false;
        return MessageDigest.isEqual(
                expected.strip().getBytes(StandardCharsets.US_ASCII),
                given.strip().getBytes(StandardCharsets.US_ASCII));
    }

    /** The static code for this activity (HMAC fallback when not reading from the DB column). */
    public Code current(UUID activityId, Instant now) {
        return new Code(token(activityId), null);
    }

    public boolean isValid(UUID activityId, String token, Instant now) {
        return matches(token(activityId), token);
    }

    /** Members may check themselves in from {@link #OPENS_BEFORE} before the start to {@link #CLOSES_AFTER} after it. */
    public static boolean isOpen(Instant startsAt, Instant now) {
        return !now.isBefore(startsAt.minus(OPENS_BEFORE)) && !now.isAfter(startsAt.plus(CLOSES_AFTER));
    }

    private String token(UUID activityId) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            byte[] digest = mac.doFinal(("checkin:" + activityId).getBytes(StandardCharsets.US_ASCII));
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
