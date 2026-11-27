package sa.cx.athar.dto;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.regex.Pattern;

public record UpgradeRequestDTO(
        @NotBlank String targetTierCode,
        @Size(max = 255) String linkedinUrl,
        @Size(max = 700_000) String photoUrl) {

    private static final Pattern LINKEDIN_URL_RE =
            Pattern.compile("(?i)^https?://([a-z0-9-]+\\.)?linkedin\\.com/.*$");

    @AssertTrue(message = "Valid LinkedIn profile URL expected")
    public boolean isLinkedinUrlValid() {
        return linkedinUrl == null || linkedinUrl.isBlank() || LINKEDIN_URL_RE.matcher(linkedinUrl.strip()).matches();
    }
}
