package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.ActivityAttendance;

public interface ActivityAttendanceRepository extends JpaRepository<ActivityAttendance, Long> {

    boolean existsByActivityIdAndMemberId(Long activityId, Long memberId);

    long countByMemberId(Long memberId);
}
