package sa.cx.athar.ai.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record ChatRequestDTO(@NotBlank @Size(max = 2000) String message,
                             @Size(max = 120) String requesterName,
                             @Email @Size(max = 254) String requesterEmail,
                             Boolean escalate) {
    public ChatRequestDTO(String message) {
        this(message, null, null, false);
    }

    public ChatRequestDTO(String message, String requesterName) {
        this(message, requesterName, null, false);
    }

    public ChatRequestDTO(String message, String requesterName, String requesterEmail) {
        this(message, requesterName, requesterEmail, false);
    }
}
