package sa.cx.athar.dto;

import jakarta.validation.constraints.*;

public record CESScoreDTO(
        @NotBlank @Size(max = 40) String touchpoint,
        @Min(1) @Max(7) int score,
        @Size(max = 2000) String comment) {}
