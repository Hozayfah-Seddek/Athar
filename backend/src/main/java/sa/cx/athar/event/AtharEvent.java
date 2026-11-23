package sa.cx.athar.event;

import java.time.Instant;
import java.util.UUID;

/** Athar domain events (JOIN, ATTEND, RENEW, CES_PULSE). Immutable, ID-only payloads — no PII. */
public sealed interface AtharEvent {

    Instant occurredAt();

    record MemberJoinedEvent(UUID memberId, String tierCode, Instant occurredAt) implements AtharEvent {}

    record MemberRenewedEvent(UUID memberId, Instant newExpiry, Instant occurredAt) implements AtharEvent {}

    record EventAttendedEvent(UUID memberId, UUID activityId, int points, boolean volunteer, Instant occurredAt)
            implements AtharEvent {}

    record CesEvaluatedEvent(UUID evaluationId, UUID memberId, int score, Instant occurredAt) implements AtharEvent {}
}
