package sa.cx.athar.dto;

import jakarta.validation.constraints.*;
import sa.cx.athar.model.Activity;

import java.time.Instant;
import java.util.UUID;

public record ActivityDTO(UUID id,
                          @NotBlank @Size(max = 200) String titleAr,
                          @NotNull Activity.Type type,
                          @NotNull Instant startsAt,
                          @Min(0) int points) {

    public static ActivityDTO of(Activity a) {
        return new ActivityDTO(a.getId(), a.getTitleAr(), a.getType(), a.getStartsAt(), a.getPoints());
    }

    /** Staff check-in by scanning the member QR badge (encodes the membership number). */
    public record AttendanceRequest(@NotBlank String membershipNumber) {}
}
