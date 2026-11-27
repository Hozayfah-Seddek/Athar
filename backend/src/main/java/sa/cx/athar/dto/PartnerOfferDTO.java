package sa.cx.athar.dto;

import sa.cx.athar.model.PartnerOffer;

import java.time.LocalDate;
import java.util.UUID;

public record PartnerOfferDTO(UUID id, String partnerNameAr, String titleAr, String descriptionAr,
                              String discountCode, String minTierCode, LocalDate expiresAt) {

    public static PartnerOfferDTO of(PartnerOffer o) {
        return new PartnerOfferDTO(o.getId(), o.getPartnerNameAr(), o.getTitleAr(), o.getDescriptionAr(),
                o.getDiscountCode(), o.getMinTierCode(), o.getExpiresAt());
    }
}
