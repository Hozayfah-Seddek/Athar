package sa.cx.athar.dto;

import sa.cx.athar.model.Member;

import java.time.Instant;
import java.util.Set;

/** Self-service dashboard view of the signed-in member. */
public record MemberDashboardDTO(String membershipNumber, String fullNameAr, String fullNameEn, String tierCode,
                                 String tierNameAr, String status, int points, Set<String> badges,
                                 Instant joinedAt, Instant expiresAt,
                                 long eventsAttended, long workshopsAttended,
                                 long volunteerCount, long cesResponses) {

    public static MemberDashboardDTO of(Member m) {
        return of(m, 0, 0, 0, 0);
    }

    public static MemberDashboardDTO of(Member m, long eventsAttended, long workshopsAttended,
                                        long volunteerCount, long cesResponses) {
        return new MemberDashboardDTO(m.getMembershipNumber(), m.getFullNameAr(), m.getFullNameEn(),
                m.getTier().getCode(), m.getTier().getNameAr(), m.getStatus().name(), m.getPoints(),
                Set.copyOf(m.getBadges()), m.getJoinedAt(), m.getExpiresAt(),
                eventsAttended, workshopsAttended, volunteerCount, cesResponses);
    }
}
