package sa.cx.athar.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.Payment;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Payment> findByTapChargeId(String tapChargeId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    List<Payment> findByMemberAndStatus(Member member, Payment.Status status);

    @EntityGraph(attributePaths = {"member", "member.tier", "targetTier"})
    List<Payment> findByPaymentMethodOrderByCreatedAtDesc(Payment.PaymentMethod paymentMethod);

    long countByPaymentMethodAndStatus(Payment.PaymentMethod paymentMethod, Payment.Status status);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @EntityGraph(attributePaths = {"member", "member.tier", "targetTier"})
    @Query("SELECT p FROM Payment p WHERE p.id = :id")
    Optional<Payment> findByIdForUpdate(@Param("id") UUID id);

    Optional<Payment> findFirstByMemberIdAndPaymentMethodAndStatusOrderByCreatedAtDesc(
            UUID memberId, Payment.PaymentMethod paymentMethod, Payment.Status status);
}
