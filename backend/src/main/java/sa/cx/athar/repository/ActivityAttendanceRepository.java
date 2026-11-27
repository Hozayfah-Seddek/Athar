package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import sa.cx.athar.dto.ActivityCountDTO;
import sa.cx.athar.model.Activity;
import sa.cx.athar.model.ActivityAttendance;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface ActivityAttendanceRepository extends JpaRepository<ActivityAttendance, UUID> {

    boolean existsByActivityIdAndMemberId(UUID activityId, UUID memberId);

    long countByMemberId(UUID memberId);

    long countByMemberIdAndActivityType(UUID memberId, Activity.Type type);

    long countByActivityId(UUID activityId);

    long countByAttendedAtAfter(Instant since);

    @EntityGraph(attributePaths = {"member", "member.tier"})
    List<ActivityAttendance> findByActivityIdOrderByAttendedAtDesc(UUID activityId);

    @Query("""
            select new sa.cx.athar.dto.ActivityCountDTO(a.activity.id, count(a))
            from ActivityAttendance a group by a.activity.id""")
    List<ActivityCountDTO> countPerActivity();
}
