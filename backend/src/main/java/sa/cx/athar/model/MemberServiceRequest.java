package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** In-app service inquiry stored in {@code member_service_request} (V14). Keeps member PII private. */
@Entity
@Table(name = "member_service_request")
@Getter
@Setter
@NoArgsConstructor
public class MemberServiceRequest {

    public enum Status { PENDING, ACCEPTED, DECLINED, CANCELLED }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "service_id", nullable = false)
    private MemberServiceOffering service;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "requester_member_id", nullable = false)
    private Member requester;

    @Column(nullable = false)
    private String message;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private Status status = Status.PENDING;

    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;

    public void transitionTo(Status next, boolean isProvider) {
        if (next == null) {
            throw new IllegalArgumentException("Status is required");
        }
        if (this.status != Status.PENDING) {
            throw new IllegalStateException("Service request is already " + this.status);
        }
        if (next == Status.ACCEPTED || next == Status.DECLINED) {
            if (!isProvider) {
                throw new IllegalStateException("Only the service provider can accept or decline a request");
            }
            this.status = next;
        } else if (next == Status.CANCELLED) {
            if (isProvider) {
                throw new IllegalStateException("Provider should decline rather than cancel a request");
            }
            this.status = Status.CANCELLED;
        } else {
            throw new IllegalStateException("Cannot transition service request to " + next);
        }
    }
}
