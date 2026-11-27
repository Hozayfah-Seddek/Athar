package sa.cx.athar.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import sa.cx.athar.model.CxDomain;

import java.util.UUID;

public record CxDomainDTO(UUID id, String nameAr, String nameEn, String category, boolean active, int sortOrder) {

    public static CxDomainDTO of(CxDomain d) {
        return new CxDomainDTO(d.getId(), d.getNameAr(), d.getNameEn(), d.getCategory(), d.isActive(), d.getSortOrder());
    }

    public record Input(
            @NotBlank @Size(max = 120) @Pattern(regexp = "^[^,،]+$", message = "Domain name must not contain commas") String nameAr,
            @Size(max = 120) @Pattern(regexp = "^[^,،]*$", message = "Domain name must not contain commas") String nameEn,
            @Size(max = 80) String category,
            Boolean active,
            @Min(0) Integer sortOrder) {}
}
