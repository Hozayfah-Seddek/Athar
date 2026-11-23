package sa.cx.athar.dto;

import sa.cx.athar.model.SupportTicket;

import java.time.Instant;
import java.util.UUID;

/** Row in the staff ticket triage table. Every text field is Zero-PII (redacted question, derived summary). */
public record TicketRowDTO(UUID id, String department, String intent, String priority, String summaryAr,
                           String questionRedacted, String membershipNumber, String status, String staffNote,
                           Instant createdAt, Instant updatedAt) {

    public static TicketRowDTO of(SupportTicket t) {
        return new TicketRowDTO(t.getId(), name(t.getDepartment()), t.getIntent(), name(t.getPriority()),
                t.getSummaryAr(), t.getQuestionRedacted(), t.getMembershipNumber(), name(t.getStatus()),
                t.getStaffNote(), t.getCreatedAt(), t.getUpdatedAt());
    }

    private static String name(Enum<?> e) {
        return e == null ? null : e.name();
    }

    /** PATCH body: either field may be null to leave it unchanged. */
    public record Update(SupportTicket.Status status, String staffNote) {}
}
