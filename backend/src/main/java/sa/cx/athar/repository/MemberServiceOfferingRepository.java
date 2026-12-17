package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MemberServiceOffering;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MemberServiceOfferingRepository extends JpaRepository<MemberServiceOffering, UUID> {

    @EntityGraph(attributePaths = {"provider", "provider.tier"})
    List<MemberServiceOffering> findByActiveTrueAndProviderStatusInOrderByCreatedAtDesc(
            Collection<Member.Status> statuses);

    @EntityGraph(attributePaths = {"provider", "provider.tier"})
    List<MemberServiceOffering> findByActiveTrueAndServiceTypeAndProviderStatusInOrderByCreatedAtDesc(
            MemberServiceOffering.ServiceType serviceType,
            Collection<Member.Status> statuses);

    @EntityGraph(attributePaths = {"provider", "provider.tier"})
    List<MemberServiceOffering> findByProviderIdOrderByCreatedAtDesc(UUID providerId);

    @EntityGraph(attributePaths = {"provider", "provider.tier"})
    Optional<MemberServiceOffering> findByIdAndProviderId(UUID id, UUID providerId);

    @EntityGraph(attributePaths = {"provider", "provider.tier"})
    Optional<MemberServiceOffering> findWithProviderById(UUID id);
}
