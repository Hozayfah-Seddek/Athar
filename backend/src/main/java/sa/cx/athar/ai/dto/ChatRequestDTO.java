package sa.cx.athar.ai.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChatRequestDTO(@NotBlank @Size(max = 2000) String message) {}
