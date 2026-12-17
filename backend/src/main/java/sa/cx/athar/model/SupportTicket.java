package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "support_ticket")
@Getter
@Setter
@NoArgsConstructor
public class SupportTicket {

    public enum Department { MEMBERSHIP, FINANCE, EVENTS, LEGAL }

    public enum Category {
        INQUIRY, COMPLAINT, SUGGESTION, SERVICE_REQUEST,
        LEADERSHIP_MEETING, HOST_EVENT, JOB_POSTING, SPONSORSHIP
    }

    public enum Status { OPEN, IN_PROGRESS, WAITING_FOR_MEMBER, CLOSED }

    public enum Priority { LOW, NORMAL, HIGH }

    /**
     * Initial priority derived from the responsible department/branch.
     * Staff may override priority afterwards via {@link #triage}.
     */
    public static Priority defaultPriorityFor(Department department) {
        if (department == null) return Priority.NORMAL;
        return switch (department) {
            case LEGAL, FINANCE -> Priority.HIGH;
            case MEMBERSHIP -> Priority.NORMAL;
            case EVENTS -> Priority.LOW;
        };
    }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Enumerated(EnumType.STRING)
    private Department department;

    @Enumerated(EnumType.STRING)
    private Category category = Category.INQUIRY;

    private String intent;

    /** Never store raw user text here — only PrivacyFilter output. */
    private String questionRedacted;

    @Enumerated(EnumType.STRING)
    private Status status = Status.OPEN;

    @Enumerated(EnumType.STRING)
    private Priority priority = Priority.NORMAL;

    /** Short Arabic title derived from the redacted question (Zero-PII). */
    private String summaryAr;

    /** Public certificate id (ATH-########) if the user mentioned one; never email/phone/name. */
    private String membershipNumber;

    /** Signed-in member who opened this ticket, if authenticated at handoff time. */
    @Column(name = "member_id")
    private UUID memberId;

    /** Name entered separately by an anonymous visitor for staff ticket triage; never sent to the AI. */
    @Column(name = "requester_name", length = 120)
    private String requesterName;

    /** Email entered separately by an anonymous visitor for staff follow-up; never sent to the AI. */
    @Column(name = "requester_email", length = 254)
    private String requesterEmail;

    /** Internal staff note written while handling the ticket. */
    private String staffNote;

    private UUID assignedTo;

    private Instant updatedAt;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;

    /** Staff triage transition; any status may move to any other (reopen is allowed). */
    public void triage(Status newStatus, String note, Instant now) {
        triage(newStatus, null, note, null, false, now);
    }

    /** Staff triage transition with optional assignee update. */
    public void triage(Status newStatus, String note, UUID assignee, boolean changeAssignee, Instant now) {
        triage(newStatus, null, note, assignee, changeAssignee, now);
    }

    /** Staff triage transition with optional priority and assignee update. */
    public void triage(Status newStatus, Priority newPriority, String note, UUID assignee, boolean changeAssignee, Instant now) {
        if (newStatus != null) status = newStatus;
        if (newPriority != null) priority = newPriority;
        if (note != null) staffNote = note.isBlank() ? null : note.strip();
        if (changeAssignee) assignedTo = assignee;
        updatedAt = now;
    }
}
