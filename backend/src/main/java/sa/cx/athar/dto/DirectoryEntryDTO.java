package sa.cx.athar.dto;

import java.util.List;

/** Public member directory entry (Zero-PII: excludes email, phone, nationalId, and membershipNumber). */
public record DirectoryEntryDTO(String fullNameAr, String fullNameEn, String tierNameAr,
                                String bioAr, List<String> specialties, boolean speakerAvailable) {

    public DirectoryEntryDTO(String fullNameAr, String fullNameEn, String tierNameAr,
                             String bioAr, String[] specialties, boolean speakerAvailable) {
        this(fullNameAr, fullNameEn, tierNameAr, bioAr,
                specialties == null ? List.of() : List.of(specialties), speakerAvailable);
    }
}
