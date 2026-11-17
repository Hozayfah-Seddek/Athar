package sa.cx.athar.dto;

import sa.cx.athar.model.Activity;

import java.time.Instant;

/** Activity row for the staff manager, with live attendee count. */
public record AdminActivityDTO(Long id, String titleAr, Activity.Type type, Instant startsAt, int points,
                               long attendeeCount) {

    public static AdminActivityDTO of(Activity a, long attendeeCount) {
        return new AdminActivityDTO(a.getId(), a.getTitleAr(), a.getType(), a.getStartsAt(), a.getPoints(),
                attendeeCount);
    }
}
