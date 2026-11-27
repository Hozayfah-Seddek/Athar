package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import sa.cx.athar.dto.CesTouchpointDTO;
import sa.cx.athar.model.CESEvaluation;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface CESEvaluationRepository extends JpaRepository<CESEvaluation, UUID> {

    @Query("select avg(e.score) from CESEvaluation e where e.createdAt >= :since")
    Double averageScoreSince(Instant since);

    long countByCreatedAtAfter(Instant since);

    long countByMemberId(UUID memberId);

    @Query("""
            select new sa.cx.athar.dto.CesTouchpointDTO(e.touchpoint, avg(e.score), count(e))
            from CESEvaluation e
            where e.createdAt >= :since
            group by e.touchpoint
            order by avg(e.score) asc, count(e) desc""")
    List<CesTouchpointDTO> averageByTouchpointSince(@Param("since") Instant since);
}
