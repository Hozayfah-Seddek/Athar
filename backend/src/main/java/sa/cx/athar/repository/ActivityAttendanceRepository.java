package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import sa.cx.athar.dto.ActivityCountDTO;
import sa.cx.athar.model.ActivityAttendance;

import java.time.Instant;
import java.util.List;

public interface ActivityAttendanceRepository extends JpaRepository<ActivityAttendance, Long> {

    boolean existsByActivityIdAndMemberId(Long activityId, Long memberId);

    long countByMemberId(Long memberId);

    long countByActivityId(Long activityId);

    long countByAttendedAtAfter(Instant since);

    @EntityGraph(attributePaths = {"member", "member.tier"})
    List<ActivityAttendance> findByActivityIdOrderByAttendedAtDesc(Long activityId);

    @Query("""
            select new sa.cx.athar.dto.ActivityCountDTO(a.activity.id, count(a))
            from ActivityAttendance a group by a.activity.id""")
    List<ActivityCountDTO> countPerActivity();
}
