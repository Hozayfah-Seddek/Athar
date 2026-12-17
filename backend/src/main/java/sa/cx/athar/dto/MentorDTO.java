package sa.cx.athar.dto;

import java.util.List;
import java.util.UUID;

/** Public mentor profile (Zero-PII: excludes email, phone, nationalId, and membershipNumber). */
public record MentorDTO(UUID memberId,
                        String fullNameAr,
                        String fullNameEn,
                        String tierNameAr,
                        String bioAr,
                        List<String> specialties) {

    public MentorDTO(UUID memberId, String fullNameAr, String fullNameEn,
                     String tierNameAr, String bioAr, String[] specialties) {
        this(memberId, fullNameAr, fullNameEn, tierNameAr, bioAr,
                specialties == null ? List.of() : List.of(specialties));
    }
}
