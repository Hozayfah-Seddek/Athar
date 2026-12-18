package sa.cx.athar.dto;

import sa.cx.athar.model.Member;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

/** Self-service dashboard view of the signed-in member. */
public record MemberDashboardDTO(String membershipNumber, String fullNameAr, String fullNameEn, String tierCode,
                                 String tierNameAr, String status, int points, Set<String> badges,
                                 Instant joinedAt, Instant expiresAt,
                                 long eventsAttended, long workshopsAttended,
                                 long volunteerCount, long cesResponses,
                                 String accountType, int annualFeeHalalas, String linkedinUrl,
                                 String welcomePostStatus, LocalDate welcomePostScheduledFor,
                                 String pendingBankTransferRef, List<UpgradeOptionDTO> upgradeOptions,
                                 String referralCode, long referredCount, int referralPointsEarned,
                                 String tierCardBgImage) {

    public static MemberDashboardDTO of(Member m) {
        return of(m, 0, 0, 0, 0);
    }

    public static MemberDashboardDTO of(Member m, long eventsAttended, long workshopsAttended,
                                        long volunteerCount, long cesResponses) {
        return of(m, eventsAttended, workshopsAttended, volunteerCount, cesResponses, null, List.of());
    }

    public static MemberDashboardDTO of(Member m, long eventsAttended, long workshopsAttended,
                                        long volunteerCount, long cesResponses,
                                        String pendingBankTransferRef, List<UpgradeOptionDTO> upgradeOptions) {
        return of(m, eventsAttended, workshopsAttended, volunteerCount, cesResponses,
                pendingBankTransferRef, upgradeOptions, 0L, 0);
    }

    public static MemberDashboardDTO of(Member m, long eventsAttended, long workshopsAttended,
                                        long volunteerCount, long cesResponses,
                                        String pendingBankTransferRef, List<UpgradeOptionDTO> upgradeOptions,
                                        long referredCount, int referralPointsEarned) {
        String acctType = m.getAccountType() != null ? m.getAccountType().name() : Member.AccountType.INDIVIDUAL.name();
        String welcomeStatus = m.getWelcomePostStatus() != null
                ? m.getWelcomePostStatus().name()
                : Member.WelcomePostStatus.NOT_APPLICABLE.name();
        return new MemberDashboardDTO(
                m.getMembershipNumber(), m.getFullNameAr(), m.getFullNameEn(),
                m.getTier().getCode(), m.getTier().getNameAr(), m.getStatus().name(), m.getPoints(),
                Set.copyOf(m.getBadges()), m.getJoinedAt(), m.getExpiresAt(),
                eventsAttended, workshopsAttended, volunteerCount, cesResponses,
                acctType, m.getTier().getAnnualFeeHalalas(), m.getLinkedinUrl(),
                welcomeStatus, m.getWelcomePostScheduledFor(),
                pendingBankTransferRef, upgradeOptions != null ? upgradeOptions : List.of(),
                m.getReferralCode(), referredCount, referralPointsEarned, m.getTier().getCardBgImage());
    }
}
