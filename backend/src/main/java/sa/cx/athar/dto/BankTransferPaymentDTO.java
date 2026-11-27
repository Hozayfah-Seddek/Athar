package sa.cx.athar.dto;

import sa.cx.athar.model.Payment;

import java.time.Instant;
import java.util.UUID;

public record BankTransferPaymentDTO(UUID id, UUID memberId, String membershipNumber, String fullNameAr,
                                     String tierNameAr, String purpose, int amountHalalas, String status,
                                     String bankTransferReference, String bankTransferNote, Instant createdAt) {

    public static BankTransferPaymentDTO of(Payment p) {
        String tierName = p.getTargetTier() != null
                ? p.getTargetTier().getNameAr()
                : p.getMember().getTier().getNameAr();
        return new BankTransferPaymentDTO(
                p.getId(),
                p.getMember().getId(),
                p.getMember().getMembershipNumber(),
                p.getMember().getFullNameAr(),
                tierName,
                p.getPurpose().name(),
                p.getAmountHalalas(),
                p.getStatus().name(),
                p.getBankTransferReference(),
                p.getBankTransferNote(),
                p.getCreatedAt()
        );
    }
}
