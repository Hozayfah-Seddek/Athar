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
                             List<TierCountDTO> activeByTier, List<DepartmentCountDTO> unresolvedByDepartment) {}
