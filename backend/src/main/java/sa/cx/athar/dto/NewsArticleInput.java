package sa.cx.athar.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record NewsArticleInput(
        @Size(max = 160)
        @Pattern(regexp = "^$|^[a-z0-9]+(?:-[a-z0-9]+)*$",
                message = "Slug must contain lowercase letters, numbers, and hyphens")
        String slug,
        @NotBlank @Size(max = 250) String titleAr,
        @Size(max = 600) String summaryAr,
        @NotBlank @Size(max = 20000) String bodyMd,
        @Size(max = 80) String category,
        boolean published) {}
