package sa.cx.athar.ai.dto;

import java.util.List;
import java.util.UUID;

/** handoffTicketId is set when the assistant declined to answer and routed the question to staff. */
public record ChatResponseDTO(String answer, List<String> citations, String intent, String department,
                              UUID handoffTicketId) {}
