package sa.cx.athar.dto;

import sa.cx.athar.model.MembershipTier;

import java.util.UUID;

public record TierDTO(UUID id, String code, String nameAr, String nameEn, int annualFeeHalalas,
                      String benefitsAr, String status, String visibility) {

    public static TierDTO of(MembershipTier t) {
        return new TierDTO(t.getId(), t.getCode(), t.getNameAr(), t.getNameEn(), t.getAnnualFeeHalalas(),
                t.getBenefitsAr(), t.getStatus().name(), t.getVisibility().name());
    }
}
