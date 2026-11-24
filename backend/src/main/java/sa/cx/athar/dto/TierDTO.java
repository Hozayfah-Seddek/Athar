package sa.cx.athar.dto;

import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;

import java.util.UUID;

public record TierDTO(UUID id, String code, String nameAr, String nameEn, int annualFeeHalalas,
                      String benefitsAr, String status, String visibility, String audience) {

    public static TierDTO of(MembershipTier t) {
        String audience = t.getAudience() == null ? Member.AccountType.INDIVIDUAL.name() : t.getAudience().name();
        return new TierDTO(t.getId(), t.getCode(), t.getNameAr(), t.getNameEn(), t.getAnnualFeeHalalas(),
                t.getBenefitsAr(), t.getStatus().name(), t.getVisibility().name(), audience);
    }
}
