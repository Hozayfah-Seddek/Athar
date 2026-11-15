package sa.cx.athar.event;

import java.time.Instant;

/** Athar domain events (JOIN, ATTEND, RENEW, CES_PULSE). Immutable, ID-only payloads — no PII. */
public sealed interface AtharEvent {

    Instant occurredAt();

    record MemberJoinedEvent(Long memberId, String tierCode, Instant occurredAt) implements AtharEvent {}

    record MemberRenewedEvent(Long memberId, Instant newExpiry, Instant occurredAt) implements AtharEvent {}

    record EventAttendedEvent(Long memberId, Long activityId, int points, boolean volunteer, Instant occurredAt)
            implements AtharEvent {}

    record CesEvaluatedEvent(Long evaluationId, Long memberId, int score, Instant occurredAt) implements AtharEvent {}
}
