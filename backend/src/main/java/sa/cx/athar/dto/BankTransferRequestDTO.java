package sa.cx.athar.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record BankTransferRequestDTO(
        @NotBlank @Size(max = 120) String bankTransferReference,
        @Size(max = 500) String note) {}
