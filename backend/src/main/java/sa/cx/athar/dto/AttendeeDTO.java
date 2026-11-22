package sa.cx.athar.dto;

import sa.cx.athar.model.ActivityAttendance;

import java.time.Instant;

/** One checked-in member for an activity (staff view). */
public record AttendeeDTO(String membershipNumber, String fullNameAr, String tierNameAr, Instant attendedAt) {

    public static AttendeeDTO of(ActivityAttendance a) {
        return new AttendeeDTO(a.getMember().getMembershipNumber(), a.getMember().getFullNameAr(),
                a.getMember().getTier().getNameAr(), a.getAttendedAt());
    }
}
