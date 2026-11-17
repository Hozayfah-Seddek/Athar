package sa.cx.athar.dto;

import sa.cx.athar.model.SupportTicket;

import java.time.Instant;

/** Row in the staff ticket triage table. Every text field is Zero-PII (redacted question, derived summary). */
public record TicketRowDTO(Long id, String department, String intent, String priority, String summaryAr,
                           String questionRedacted, String membershipNumber, String status, String staffNote,
                           Instant createdAt, Instant updatedAt) {

    public static TicketRowDTO of(SupportTicket t) {
        return new TicketRowDTO(t.getId(), t.getDepartment().name(), t.getIntent(), t.getPriority().name(),
                t.getSummaryAr(), t.getQuestionRedacted(), t.getMembershipNumber(), t.getStatus().name(),
                t.getStaffNote(), t.getCreatedAt(), t.getUpdatedAt());
    }

    /** PATCH body: either field may be null to leave it unchanged. */
    public record Update(SupportTicket.Status status, String staffNote) {}
}
