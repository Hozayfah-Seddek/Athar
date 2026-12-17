package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.MemberServiceRequest;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MemberServiceRequestRepository extends JpaRepository<MemberServiceRequest, UUID> {

    @EntityGraph(attributePaths = {"service", "service.provider", "service.provider.tier", "requester", "requester.tier"})
    List<MemberServiceRequest> findByServiceProviderIdOrRequesterIdOrderByCreatedAtDesc(
            UUID providerId, UUID requesterId);

    @EntityGraph(attributePaths = {"service", "service.provider", "service.provider.tier", "requester", "requester.tier"})
    Optional<MemberServiceRequest> findWithDetailsById(UUID id);
}
