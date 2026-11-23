package sa.cx.athar.dto;

import sa.cx.athar.model.Member;

import java.time.Instant;
import java.util.UUID;

/** Row in the staff applications registry (Zero-PII: never exposes nationalId or birthDate). */
public record ApplicationRowDTO(UUID id, String membershipNumber, String fullNameAr, String email,
                                String tierCode, String status, Instant createdAt,
                                String tierNameAr, int points, Instant expiresAt) {

    public static ApplicationRowDTO of(Member m) {
        return new ApplicationRowDTO(m.getId(), m.getMembershipNumber(), m.getFullNameAr(), m.getEmail(),
                m.getTier().getCode(), m.getStatus().name(), m.getCreatedAt(),
                m.getTier().getNameAr(), m.getPoints(), m.getExpiresAt());
    }
}
