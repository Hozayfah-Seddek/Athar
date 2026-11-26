package sa.cx.athar.dto;

import sa.cx.athar.model.SupportTicket;

import java.time.Instant;
import java.util.UUID;

/** Staff ticket row; question/summary are redacted, while requester details are separate handoff fields. */
public record TicketRowDTO(UUID id, String department, String intent, String priority, String summaryAr,
                           String questionRedacted, String membershipNumber, String requesterName, String requesterEmail,
                           String status, String staffNote,
                           Instant createdAt, Instant updatedAt, UUID assignedTo, UUID memberId) {

    public static TicketRowDTO of(SupportTicket t) {
        return new TicketRowDTO(t.getId(), name(t.getDepartment()), t.getIntent(), name(t.getPriority()),
                t.getSummaryAr(), t.getQuestionRedacted(), t.getMembershipNumber(), t.getRequesterName(),
                t.getRequesterEmail(), name(t.getStatus()),
                t.getStaffNote(), t.getCreatedAt(), t.getUpdatedAt(), t.getAssignedTo(), t.getMemberId());
    }

    private static String name(Enum<?> e) {
        return e == null ? null : e.name();
    }

    /** PATCH body: null leaves the field unchanged; empty assignedTo unassigns. */
    public record Update(SupportTicket.Status status, SupportTicket.Priority priority, String staffNote, String assignedTo) {
        public Update(SupportTicket.Status status, String staffNote) {
            this(status, null, staffNote, null);
        }

        public Update(SupportTicket.Status status, String staffNote, String assignedTo) {
            this(status, null, staffNote, assignedTo);
        }
    }
}
