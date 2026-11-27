package sa.cx.athar.ai.dto;

import java.util.List;
import java.util.UUID;

/**
 * requesterDetailsRequired indicates that an anonymous visitor must provide contact details before handoff.
 * redirectPath / redirectLabel are populated only when the caller is authorized to visit the target route.
 * autoRedirect is true when the user explicitly asked to navigate to an authorized page (skip confirmation).
 * escalationOffered is true when no confident answer was found and the UI should ask before opening a ticket.
 */
public record ChatResponseDTO(String answer, List<String> citations, String intent, String department,
                              UUID handoffTicketId, boolean requesterDetailsRequired,
                              String redirectPath, String redirectLabel, boolean autoRedirect,
                              boolean escalationOffered, String agentRole) {

    public ChatResponseDTO(String answer, List<String> citations, String intent, String department,
                           UUID handoffTicketId, boolean requesterDetailsRequired,
                           String redirectPath, String redirectLabel, boolean autoRedirect,
                           boolean escalationOffered) {
        this(answer, citations, intent, department, handoffTicketId, requesterDetailsRequired,
                redirectPath, redirectLabel, autoRedirect, escalationOffered, null);
    }

    public ChatResponseDTO(String answer, List<String> citations, String intent, String department,
                           UUID handoffTicketId) {
        this(answer, citations, intent, department, handoffTicketId, false, null, null, false, false, null);
    }

    public ChatResponseDTO(String answer, List<String> citations, String intent, String department,
                           UUID handoffTicketId, boolean requesterDetailsRequired) {
        this(answer, citations, intent, department, handoffTicketId, requesterDetailsRequired, null, null, false, false, null);
    }

    public ChatResponseDTO(String answer, List<String> citations, String intent, String department,
                           UUID handoffTicketId, boolean requesterDetailsRequired,
                           String redirectPath, String redirectLabel) {
        this(answer, citations, intent, department, handoffTicketId, requesterDetailsRequired,
                redirectPath, redirectLabel, false, false, null);
    }

    public ChatResponseDTO(String answer, List<String> citations, String intent, String department,
                           UUID handoffTicketId, boolean requesterDetailsRequired,
                           String redirectPath, String redirectLabel, boolean autoRedirect) {
        this(answer, citations, intent, department, handoffTicketId, requesterDetailsRequired,
                redirectPath, redirectLabel, autoRedirect, false, null);
    }

    public ChatResponseDTO withAgentRole(String role) {
        if (this.agentRole != null && !this.agentRole.isBlank()) {
            return this;
        }
        return new ChatResponseDTO(answer, citations, intent, department, handoffTicketId,
                requesterDetailsRequired, redirectPath, redirectLabel, autoRedirect, escalationOffered, role);
    }
}
