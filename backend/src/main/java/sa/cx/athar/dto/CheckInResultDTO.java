package sa.cx.athar.dto;

/**
 * Result shown to staff right after scanning a badge, so they can confirm the right person at the door.
 * alreadyCheckedIn = true means the scan was a repeat and no points were awarded.
 */
public record CheckInResultDTO(String membershipNumber, String fullNameAr, String tierNameAr,
                               boolean alreadyCheckedIn, int pointsAwarded, int totalPoints, long attendeeCount) {}
