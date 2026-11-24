package sa.cx.athar.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import sa.cx.athar.model.MemberProfile;

import java.util.List;

/** Signed-in member's own directory profile & PDPL consent settings. */
public record MemberProfileDTO(
        @Size(max = 1000) String bioAr,
        @Size(max = 10) List<@NotBlank @Size(max = 60) String> specialties,
        boolean showInDirectory,
        boolean speakerAvailable) {

    public static MemberProfileDTO empty() {
        return new MemberProfileDTO("", List.of(), false, false);
    }

    public static MemberProfileDTO of(MemberProfile p) {
        return new MemberProfileDTO(
                p.getBioAr() == null ? "" : p.getBioAr(),
                p.getSpecialties() == null ? List.of() : List.of(p.getSpecialties()),
                p.isShowInDirectory(),
                p.isSpeakerAvailable());
    }
}
