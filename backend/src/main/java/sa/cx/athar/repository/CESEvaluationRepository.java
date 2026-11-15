package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import sa.cx.athar.model.CESEvaluation;

import java.time.Instant;

public interface CESEvaluationRepository extends JpaRepository<CESEvaluation, Long> {

    @Query("select avg(e.score) from CESEvaluation e where e.createdAt >= :since")
    Double averageScoreSince(Instant since);

    long countByCreatedAtAfter(Instant since);
}
