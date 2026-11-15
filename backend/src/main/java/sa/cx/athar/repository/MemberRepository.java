package sa.cx.athar.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import sa.cx.athar.model.Member;

import java.util.Optional;

public interface MemberRepository extends JpaRepository<Member, Long> {

    Optional<Member> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    @EntityGraph(attributePaths = "tier")
    Optional<Member> findByMembershipNumber(String membershipNumber);

    Optional<Member> findByPaymentReference(String paymentReference);

    long countByStatus(Member.Status status);

    @EntityGraph(attributePaths = "tier")
    Page<Member> findByRole(Member.Role role, Pageable pageable);
}
