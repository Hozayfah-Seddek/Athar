package sa.cx.athar.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import sa.cx.athar.dto.OrgDirectoryEntryDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.Organization;

import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface OrganizationRepository extends JpaRepository<Organization, UUID> {

    boolean existsByUnifiedNumber(String unifiedNumber);

    Optional<Organization> findByUnifiedNumber(String unifiedNumber);

    /** Zero-PII public organizations directory (never exposes representative mobile, email, or membership number). */
    @Query("""
            select new sa.cx.athar.dto.OrgDirectoryEntryDTO(
                o.id, o.companyName, t.code, t.nameAr, o.descriptionAr, o.websiteUrl, o.productsSummaryAr
            )
            from Member m
            join m.organization o
            join m.tier t
            where m.role = :role
              and m.status in :statuses
              and o.showInDirectory = true
            order by t.annualFeeHalalas desc, o.companyName asc""")
    List<OrgDirectoryEntryDTO> findPublicOrganizations(@Param("role") Member.Role role,
                                                       @Param("statuses") Collection<Member.Status> statuses);
}
