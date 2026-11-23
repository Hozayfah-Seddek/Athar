package sa.cx.athar.dto;

import java.time.Instant;
import java.util.UUID;

/**
 * What the staff screen needs to draw the attendance QR: the rotating token, when to fetch the next
 * one, and the window in which members can check themselves in ({@code open} is false outside it).
 * {@code refreshInMillis} is measured on the server, so a staff device whose clock is wrong still
 * fetches the next code on time ({@code expiresAt} is informational).
 */
public record CheckInCodeDTO(UUID activityId, String token, Instant expiresAt, long refreshInMillis,
                             boolean open, Instant opensAt, Instant closesAt) {}
