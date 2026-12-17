package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** 1-on-1 mentorship booking stored in V3 {@code mentorship_booking} with guarded lifecycle transitions. */
@Entity
@Table(name = "mentorship_booking")
@Getter
@Setter
@NoArgsConstructor
public class MentorshipBooking {

    public enum Status { REQUESTED, CONFIRMED, COMPLETED, CANCELLED }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "mentee_id", nullable = false)
    private Member mentee;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "mentor_id", nullable = false)
    private Member mentor;

    @Column(nullable = false, length = 255)
    private String topic;

    @Column(name = "scheduled_at", nullable = false)
    private Instant scheduledAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.REQUESTED;

    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;

    public void transitionTo(Status next, boolean isMentor) {
        if (next == null) {
            throw new IllegalArgumentException("Status is required");
        }
        switch (this.status) {
            case REQUESTED -> {
                if (next == Status.CONFIRMED) {
                    if (!isMentor) {
                        throw new IllegalStateException("Only the mentor can confirm a mentorship request");
                    }
                    this.status = Status.CONFIRMED;
                } else if (next == Status.CANCELLED) {
                    this.status = Status.CANCELLED;
                } else {
                    throw new IllegalStateException("Cannot transition mentorship from REQUESTED to " + next);
                }
            }
            case CONFIRMED -> {
                if (next == Status.COMPLETED) {
                    if (!isMentor) {
                        throw new IllegalStateException("Only the mentor can mark a mentorship as completed");
                    }
                    this.status = Status.COMPLETED;
                } else if (next == Status.CANCELLED) {
                    this.status = Status.CANCELLED;
                } else {
                    throw new IllegalStateException("Cannot transition mentorship from CONFIRMED to " + next);
                }
            }
            case COMPLETED, CANCELLED ->
                    throw new IllegalStateException("Mentorship booking is already " + this.status);
        }
    }
}
