package sa.cx.athar.dto;

import sa.cx.athar.model.Member;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Row in the staff applications registry (Zero-PII: never exposes nationalId or birthDate). */
public record ApplicationRowDTO(UUID id, String membershipNumber, String fullNameAr, String email,
                                String tierCode, String status, Instant createdAt,
                                String tierNameAr, int points, Instant expiresAt,
                                String accountType, String welcomePostStatus, LocalDate welcomePostScheduledFor,
                                String statusReason) {

    public static ApplicationRowDTO of(Member m) {
        String acctType = m.getAccountType() != null ? m.getAccountType().name() : Member.AccountType.INDIVIDUAL.name();
        String welcomeStatus = m.getWelcomePostStatus() != null
                ? m.getWelcomePostStatus().name()
                : Member.WelcomePostStatus.NOT_APPLICABLE.name();
        return new ApplicationRowDTO(m.getId(), m.getMembershipNumber(), m.getFullNameAr(), m.getEmail(),
                m.getTier().getCode(), m.getStatus().name(), m.getCreatedAt(),
                m.getTier().getNameAr(), m.getPoints(), m.getExpiresAt(),
                acctType, welcomeStatus, m.getWelcomePostScheduledFor(),
                m.getStatusReason());
    }
}
