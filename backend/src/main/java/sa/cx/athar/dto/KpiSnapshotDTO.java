package sa.cx.athar.dto;

import java.time.Instant;
import java.util.List;

/**
 * Executive KPI snapshot. Money is integer halalas (annualRevenueHalalas = sum of annual fees of ACTIVE members).
 * The first seven fields keep their original order so existing clients keep working.
 */
public record KpiSnapshotDTO(long activeMembers, long pendingApplications, long expiredMembers,
                             Double ces30dAverage, long ces30dResponses, long openTickets, Instant computedAt,
                             long suspendedMembers, long annualRevenueHalalas, long attendance30d,
                             long upcomingActivities, long highPriorityTickets,
                             List<TierCountDTO> activeByTier, List<DepartmentCountDTO> unresolvedByDepartment,
                             long pendingReview, long gracePeriodMembers, long expiringSoonMembers,
                             long zeroPointsActiveMembers, List<CesTouchpointDTO> cesByTouchpoint) {

    /** Original 7-field shape (kept for existing callers/tests); the newer metrics default to zero/empty. */
    public KpiSnapshotDTO(long activeMembers, long pendingApplications, long expiredMembers,
                          Double ces30dAverage, long ces30dResponses, long openTickets, Instant computedAt) {
        this(activeMembers, pendingApplications, expiredMembers, ces30dAverage, ces30dResponses, openTickets,
                computedAt, 0, 0, 0, 0, 0, List.of(), List.of(), 0, 0, 0, 0, List.of());
    }
}
