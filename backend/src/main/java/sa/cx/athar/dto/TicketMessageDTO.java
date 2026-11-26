package sa.cx.athar.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import sa.cx.athar.model.SupportTicketMessage;

import java.time.Instant;
import java.util.UUID;

/** Single reply in a support ticket conversation (body is PII-redacted). */
public record TicketMessageDTO(UUID id, UUID ticketId, String senderType, String senderNameAr,
                               String body, Instant createdAt) {

    public static TicketMessageDTO of(SupportTicketMessage m) {
        return new TicketMessageDTO(
                m.getId(),
                m.getTicketId(),
                m.getSenderType() == null ? null : m.getSenderType().name(),
                m.getSenderNameAr(),
                m.getBodyRedacted(),
                m.getCreatedAt());
    }

    public record Create(@NotBlank @Size(max = 2000) String body) {}
}
