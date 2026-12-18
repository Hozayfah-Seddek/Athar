package sa.cx.athar.dto;

import jakarta.validation.constraints.*;
import sa.cx.athar.model.Activity;

import java.time.Instant;
import java.util.UUID;

public record ActivityDTO(UUID id,
                          @NotBlank @Size(max = 200) String titleAr,
                          @NotNull Activity.Type type,
                          @NotNull Instant startsAt,
                          @Min(0) int points,
                          @Min(1) @Max(4) Integer minLevel) {

    public ActivityDTO(UUID id, String titleAr, Activity.Type type, Instant startsAt, int points) {
        this(id, titleAr, type, startsAt, points, 1);
    }

    public static ActivityDTO of(Activity a) {
        return new ActivityDTO(a.getId(), a.getTitleAr(), a.getType(), a.getStartsAt(), a.getPoints(), a.getMinLevel());
    }

    /** Staff check-in by scanning the member QR badge (encodes the membership number). */
    public record AttendanceRequest(@NotBlank String membershipNumber) {}
}
