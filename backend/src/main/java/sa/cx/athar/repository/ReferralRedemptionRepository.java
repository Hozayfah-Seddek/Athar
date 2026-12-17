package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import sa.cx.athar.model.ReferralRedemption;

import java.util.Optional;
import java.util.UUID;

public interface ReferralRedemptionRepository extends JpaRepository<ReferralRedemption, UUID> {

    @EntityGraph(attributePaths = "referrer")
    Optional<ReferralRedemption> findByReferredId(UUID referredId);

    long countByReferrerIdAndPointsAwardedGreaterThan(UUID referrerId, int minPoints);

    @Query("select coalesce(sum(r.pointsAwarded), 0) from ReferralRedemption r where r.referrer.id = :referrerId")
    int sumPointsAwardedByReferrerId(@Param("referrerId") UUID referrerId);
}
