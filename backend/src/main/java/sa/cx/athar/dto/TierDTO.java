package sa.cx.athar.dto;

import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.service.MembershipService;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.UUID;

public record TierDTO(UUID id, String code, String nameAr, String nameEn, int annualFeeHalalas,
                      int durationMonths, int proratedFeeHalalas,
                      String benefitsAr, String status, String visibility, String audience,
                      String cardBgImage) {

    public TierDTO(UUID id, String code, String nameAr, String nameEn, int annualFeeHalalas,
                   String benefitsAr, String status, String visibility, String audience) {
        this(id, code, nameAr, nameEn, annualFeeHalalas, 12, annualFeeHalalas,
                benefitsAr, status, visibility, audience, null);
    }

    public static TierDTO of(MembershipTier t) {
        String audience = t.getAudience() == null ? Member.AccountType.INDIVIDUAL.name() : t.getAudience().name();
        int duration = t.getDurationMonths() > 0 ? t.getDurationMonths() : 12;
        int prorated = MembershipService.calculateProratedFeeHalalas(
                t.getAnnualFeeHalalas(), LocalDate.now(ZoneId.of("Asia/Riyadh")));
        return new TierDTO(t.getId(), t.getCode(), t.getNameAr(), t.getNameEn(), t.getAnnualFeeHalalas(),
                duration, prorated, t.getBenefitsAr(), t.getStatus().name(), t.getVisibility().name(), audience,
                t.getCardBgImage());
    }
}
