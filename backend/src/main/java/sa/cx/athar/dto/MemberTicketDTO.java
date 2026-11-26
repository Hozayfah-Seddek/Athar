package sa.cx.athar.dto;

import sa.cx.athar.model.SupportTicket;

import java.time.Instant;
import java.util.UUID;

/** Member-facing ticket view: excludes internal staff notes and assignee ids. */
public record MemberTicketDTO(UUID id, String department, String intent, String priority,
                              String summaryAr, String questionRedacted, String status,
                              Instant createdAt, Instant updatedAt) {

    public static MemberTicketDTO of(SupportTicket t) {
        return new MemberTicketDTO(
                t.getId(),
                t.getDepartment() == null ? null : t.getDepartment().name(),
                t.getIntent(),
                t.getPriority() == null ? null : t.getPriority().name(),
                t.getSummaryAr(),
                t.getQuestionRedacted(),
                t.getStatus() == null ? null : t.getStatus().name(),
                t.getCreatedAt(),
                t.getUpdatedAt());
    }
}
