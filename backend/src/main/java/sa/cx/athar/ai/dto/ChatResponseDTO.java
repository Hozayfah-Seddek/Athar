package sa.cx.athar.ai.dto;

import java.util.List;
import java.util.UUID;

/** requesterDetailsRequired indicates that an anonymous visitor must provide contact details before handoff. */
public record ChatResponseDTO(String answer, List<String> citations, String intent, String department,
                              UUID handoffTicketId, boolean requesterDetailsRequired) {
    public ChatResponseDTO(String answer, List<String> citations, String intent, String department,
                           UUID handoffTicketId) {
        this(answer, citations, intent, department, handoffTicketId, false);
    }
}
