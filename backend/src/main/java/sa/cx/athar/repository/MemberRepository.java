package sa.cx.athar.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import sa.cx.athar.dto.TierCountDTO;
import sa.cx.athar.model.Member;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface MemberRepository extends JpaRepository<Member, UUID> {

    @EntityGraph(attributePaths = {"tier", "badges"})
    Optional<Member> findByEmailIgnoreCase(String email);

    Optional<Member> findByWelcomeCardToken(UUID token);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByNationalId(String nationalId);

    @EntityGraph(attributePaths = "tier")
    Optional<Member> findByMembershipNumber(String membershipNumber);

    Optional<Member> findByPaymentReference(String paymentReference);

    Optional<Member> findByReferralCodeIgnoreCase(String referralCode);

    long countByStatus(Member.Status status);

    long countByStatusAndRoleAndExpiresAtBetween(Member.Status status, Member.Role role, Instant start, Instant end);

    long countByStatusAndRoleAndPoints(Member.Status status, Member.Role role, int points);

    List<Member> findByStatusAndExpiresAtBefore(Member.Status status, Instant cutoff);

    @EntityGraph(attributePaths = "tier")
    Page<Member> findByRole(Member.Role role, Pageable pageable);

    List<Member> findByRoleOrderByFullNameAr(Member.Role role);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @EntityGraph(attributePaths = "tier")
    @Query("SELECT m FROM Member m WHERE m.id = :id")
    Optional<Member> findByIdForUpdate(@Param("id") UUID id);

    /**
     * Staff registry search. {@code pattern} is a lower-case LIKE pattern ("%" = everything);
     * pass every status to mean "no status filter" (no nullable parameters, PostgreSQL-safe).
     */
    @EntityGraph(attributePaths = "tier")
    @Query(value = """
            select m from Member m
            where m.role = :role and m.status in :statuses
              and (lower(m.fullNameAr) like :pattern escape '!' or lower(m.email) like :pattern escape '!'
                   or lower(m.membershipNumber) like :pattern escape '!')""",
           countQuery = """
            select count(m) from Member m
            where m.role = :role and m.status in :statuses
              and (lower(m.fullNameAr) like :pattern escape '!' or lower(m.email) like :pattern escape '!'
                   or lower(m.membershipNumber) like :pattern escape '!')""")
    Page<Member> search(@Param("role") Member.Role role,
                        @Param("statuses") Collection<Member.Status> statuses,
                        @Param("pattern") String pattern,
                        Pageable pageable);

    /** Annual recurring revenue in halalas: sum of the tier fee of every member in the given status. */
    @Query("select coalesce(sum(t.annualFeeHalalas), 0) from Member m join m.tier t where m.status = :status")
    long sumAnnualFeeHalalasByStatus(@Param("status") Member.Status status);

    @Query("""
            select new sa.cx.athar.dto.TierCountDTO(t.code, t.nameAr, count(m))
            from Member m join m.tier t
            where m.status = :status and m.role = :role
            group by t.code, t.nameAr, t.annualFeeHalalas
            order by t.annualFeeHalalas""")
    List<TierCountDTO> countByTier(@Param("status") Member.Status status, @Param("role") Member.Role role);
}
