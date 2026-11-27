package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.CxDomain;

import java.util.List;
import java.util.UUID;

public interface CxDomainRepository extends JpaRepository<CxDomain, UUID> {

    List<CxDomain> findByActiveTrueOrderBySortOrderAscNameArAsc();

    List<CxDomain> findAllByOrderBySortOrderAscNameArAsc();

    boolean existsByNameArIgnoreCase(String nameAr);
}
