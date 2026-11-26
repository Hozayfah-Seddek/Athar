package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.Organization;

import java.util.Optional;
import java.util.UUID;

public interface OrganizationRepository extends JpaRepository<Organization, UUID> {

    boolean existsByUnifiedNumber(String unifiedNumber);

    Optional<Organization> findByUnifiedNumber(String unifiedNumber);
}
