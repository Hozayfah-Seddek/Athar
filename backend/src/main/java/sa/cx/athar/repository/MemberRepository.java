package sa.cx.athar.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import sa.cx.athar.model.Member;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface MemberRepository extends JpaRepository<Member, Long> {

    Optional<Member> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    @EntityGraph(attributePaths = "tier")
    Optional<Member> findByMembershipNumber(String membershipNumber);

    Optional<Member> findByPaymentReference(String paymentReference);

    long countByStatus(Member.Status status);

    List<Member> findByStatusAndExpiresAtBefore(Member.Status status, Instant cutoff);

    @EntityGraph(attributePaths = "tier")
    Page<Member> findByRole(Member.Role role, Pageable pageable);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @EntityGraph(attributePaths = "tier")
    @Query("SELECT m FROM Member m WHERE m.id = :id")
    Optional<Member> findByIdForUpdate(@Param("id") Long id);
}
