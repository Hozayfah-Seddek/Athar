package sa.cx.athar.dto;

import java.util.UUID;

/** Attendance count per activity (JPQL projection). */
public record ActivityCountDTO(UUID activityId, long attendees) {}
