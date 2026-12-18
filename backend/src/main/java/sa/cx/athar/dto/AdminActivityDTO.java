package sa.cx.athar.dto;

import sa.cx.athar.model.Activity;

import java.time.Instant;
import java.util.UUID;

/** Activity row for the staff manager, with live attendee count. */
public record AdminActivityDTO(UUID id, String titleAr, Activity.Type type, Instant startsAt, int points,
                               int minLevel, long attendeeCount) {

    public static AdminActivityDTO of(Activity a, long attendeeCount) {
        return new AdminActivityDTO(a.getId(), a.getTitleAr(), a.getType(), a.getStartsAt(), a.getPoints(),
                a.getMinLevel(), attendeeCount);
    }
}
