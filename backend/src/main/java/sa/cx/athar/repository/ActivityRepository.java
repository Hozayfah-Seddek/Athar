package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.Activity;

import java.util.List;

public interface ActivityRepository extends JpaRepository<Activity, Long> {

    List<Activity> findAllByOrderByStartsAtDesc();
}
