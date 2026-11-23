package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.Objects;
import java.util.UUID;

/** One Tap payment attempt (join or renewal). Captures are idempotent and never downgraded by late failures. */
@Entity
@Table(name = "payment")
@Getter
@Setter
@NoArgsConstructor
public class Payment {

    public enum Purpose { JOIN, RENEW }

    public enum PaymentMethod { TAP_GATEWAY, BANK_TRANSFER }

    public enum Status { INITIATED, CAPTURED, FAILED }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "member_id")
    private Member member;

    @Enumerated(EnumType.STRING)
    private Purpose purpose;

    @Enumerated(EnumType.STRING)
    private PaymentMethod paymentMethod = PaymentMethod.TAP_GATEWAY;

    private int amountHalalas;
    private String currency = "SAR";
    private String reference;
    private String tapChargeId;

    @Enumerated(EnumType.STRING)
    private Status status = Status.INITIATED;

    private String gatewayStatus;
    private String qoyodInvoiceId;
    private String qoyodReceiptId;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;

    private Instant updatedAt;

    public static Payment create(Member member, Purpose purpose, int amountHalalas, String reference) {
        if (amountHalalas <= 0) {
            throw new IllegalArgumentException("Payment amount must be positive");
        }
        if (reference == null || reference.isBlank()) {
            throw new IllegalArgumentException("Payment reference must not be blank");
        }
        Payment p = new Payment();
        p.setMember(Objects.requireNonNull(member, "member"));
        p.setPurpose(Objects.requireNonNull(purpose, "purpose"));
        p.setPaymentMethod(PaymentMethod.TAP_GATEWAY);
        p.setAmountHalalas(amountHalalas);
        p.setCurrency("SAR");
        p.setReference(reference);
        p.setStatus(Status.INITIATED);
        p.setUpdatedAt(Instant.now());
        return p;
    }

    public void attachCharge(String chargeId) {
        if (this.tapChargeId != null) {
            throw new IllegalStateException("Tap charge already attached");
        }
        if (chargeId == null || chargeId.isBlank()) {
            throw new IllegalArgumentException("Charge id must not be blank");
        }
        this.tapChargeId = chargeId;
    }

    /** @return true only on the first transition to CAPTURED (caller then activates/renews membership). */
    public boolean markCaptured(String gatewayStatus, Instant now) {
        this.gatewayStatus = gatewayStatus;
        this.updatedAt = now;
        if (this.status == Status.CAPTURED) {
            return false;
        }
        this.status = Status.CAPTURED;
        return true;
    }

    public void markFailed(String gatewayStatus, Instant now) {
        if (this.status == Status.CAPTURED) {
            return;
        }
        this.status = Status.FAILED;
        this.gatewayStatus = gatewayStatus;
        this.updatedAt = now;
    }
}
