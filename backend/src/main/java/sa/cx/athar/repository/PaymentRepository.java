package sa.cx.athar.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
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
}
