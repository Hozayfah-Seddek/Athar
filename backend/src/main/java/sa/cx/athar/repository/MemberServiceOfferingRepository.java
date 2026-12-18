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

    @EntityGraph(attributePaths = {"provider", "provider.tier", "provider.organization"})
    List<MemberServiceOffering> findByActiveTrueAndApprovalStatusAndProviderStatusInOrderByCreatedAtDesc(
            MemberServiceOffering.ApprovalStatus approvalStatus,
            Collection<Member.Status> statuses);

    @EntityGraph(attributePaths = {"provider", "provider.tier", "provider.organization"})
    List<MemberServiceOffering> findByActiveTrueAndApprovalStatusAndServiceTypeAndProviderStatusInOrderByCreatedAtDesc(
            MemberServiceOffering.ApprovalStatus approvalStatus,
            MemberServiceOffering.ServiceType serviceType,
            Collection<Member.Status> statuses);

    @EntityGraph(attributePaths = {"provider", "provider.tier", "provider.organization"})
    List<MemberServiceOffering> findAllByOrderByCreatedAtDesc();

    @EntityGraph(attributePaths = {"provider", "provider.tier", "provider.organization"})
    List<MemberServiceOffering> findByApprovalStatusOrderByCreatedAtDesc(
            MemberServiceOffering.ApprovalStatus approvalStatus);

    @EntityGraph(attributePaths = {"provider", "provider.tier", "provider.organization"})
    List<MemberServiceOffering> findByProviderIdOrderByCreatedAtDesc(UUID providerId);

    @EntityGraph(attributePaths = {"provider", "provider.tier", "provider.organization"})
    Optional<MemberServiceOffering> findByIdAndProviderId(UUID id, UUID providerId);

    @EntityGraph(attributePaths = {"provider", "provider.tier", "provider.organization"})
    Optional<MemberServiceOffering> findWithProviderById(UUID id);
}
