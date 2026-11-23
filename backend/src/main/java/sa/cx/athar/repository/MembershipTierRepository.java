package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.MembershipTier;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MembershipTierRepository extends JpaRepository<MembershipTier, UUID> {

    Optional<MembershipTier> findByCode(String code);

    boolean existsByCode(String code);

    List<MembershipTier> findByStatusAndVisibilityOrderByAnnualFeeHalalas(
            MembershipTier.Status status, MembershipTier.Visibility visibility);
}
