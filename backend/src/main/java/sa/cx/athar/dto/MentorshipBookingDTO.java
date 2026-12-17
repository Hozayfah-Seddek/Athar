package sa.cx.athar.dto;

import sa.cx.athar.model.MentorshipBooking;

import java.time.Instant;
import java.util.UUID;

public record MentorshipBookingDTO(UUID id,
                                   UUID menteeId,
                                   String menteeNameAr,
                                   UUID mentorId,
                                   String mentorNameAr,
                                   String mentorTierNameAr,
                                   String topic,
                                   Instant scheduledAt,
                                   String status,
                                   String myRole,
                                   Instant createdAt) {

    public static MentorshipBookingDTO of(MentorshipBooking b, UUID viewerMemberId) {
        String role = b.getMentor().getId().equals(viewerMemberId) ? "MENTOR" : "MENTEE";
        return new MentorshipBookingDTO(
                b.getId(),
                b.getMentee().getId(),
                b.getMentee().getFullNameAr(),
                b.getMentor().getId(),
                b.getMentor().getFullNameAr(),
                b.getMentor().getTier().getNameAr(),
                b.getTopic(),
                b.getScheduledAt(),
                b.getStatus().name(),
                role,
                b.getCreatedAt());
    }
}
