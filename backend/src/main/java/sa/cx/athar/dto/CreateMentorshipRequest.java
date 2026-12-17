package sa.cx.athar.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

public record CreateMentorshipRequest(
        @NotNull UUID mentorId,
        @NotBlank @Size(max = 255) String topic,
        @NotNull Instant scheduledAt) {}
