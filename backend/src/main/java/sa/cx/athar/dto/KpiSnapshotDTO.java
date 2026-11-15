package sa.cx.athar.dto;

import java.time.Instant;

public record KpiSnapshotDTO(long activeMembers, long pendingApplications, long expiredMembers,
                             Double ces30dAverage, long ces30dResponses, long openTickets, Instant computedAt) {}
