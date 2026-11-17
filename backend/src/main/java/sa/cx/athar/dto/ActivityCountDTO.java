package sa.cx.athar.dto;

/** Attendance count per activity (JPQL projection). */
public record ActivityCountDTO(Long activityId, long attendees) {}
