package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.Set;

/**
 * Member aggregate. Owns the membership state machine:
 * PENDING_PAYMENT -> ACTIVE -> EXPIRED -> (renew) ACTIVE; any -> SUSPENDED (staff action).
 */
@Entity
@Table(name = "member")
@Getter
@Setter
@NoArgsConstructor
public class Member {

    public enum Status { PENDING_PAYMENT, ACTIVE, EXPIRED, SUSPENDED }

    public enum Role { MEMBER, STAFF }

    static final Duration TERM = Duration.ofDays(365);

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Version
    private long version;

    private String membershipNumber;
    private String fullNameAr;
    private String fullNameEn;
    private String email;
    private String phone;
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    private Role role = Role.MEMBER;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tier_id")
    private MembershipTier tier;

    @Enumerated(EnumType.STRING)
    private Status status = Status.PENDING_PAYMENT;

    private String paymentReference;
    private int points;
    private Instant joinedAt;
    private Instant expiresAt;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;

    @ElementCollection
    @CollectionTable(name = "member_badge", joinColumns = @JoinColumn(name = "member_id"))
    @Column(name = "badge")
    private Set<String> badges = new HashSet<>();

    /** Payment confirmed for a new or lapsed membership. */
    public void activate(Instant now) {
        if (status != Status.PENDING_PAYMENT && status != Status.EXPIRED) {
            throw new IllegalStateException("Cannot activate member in status " + status);
        }
        status = Status.ACTIVE;
        if (joinedAt == null) joinedAt = now;
        expiresAt = now.plus(TERM);
    }

    /** Renewal extends from the current expiry if still valid, otherwise from now. */
    public void renew(Instant now) {
        if (status != Status.ACTIVE && status != Status.EXPIRED) {
            throw new IllegalStateException("Cannot renew member in status " + status);
        }
        Instant base = (expiresAt != null && expiresAt.isAfter(now)) ? expiresAt : now;
        expiresAt = base.plus(TERM);
        status = Status.ACTIVE;
    }

    public void expire() {
        if (status != Status.ACTIVE) {
            throw new IllegalStateException("Cannot expire member in status " + status);
        }
        status = Status.EXPIRED;
    }

    /** Staff action: blocks login (SecurityConfig disables SUSPENDED accounts). Any status may be suspended once. */
    public void suspend() {
        if (status == Status.SUSPENDED) {
            throw new IllegalStateException("Cannot suspend member in status " + status);
        }
        status = Status.SUSPENDED;
    }

    /** Staff action: lifts a suspension back to whatever state the dates say the member is in. */
    public void reinstate(Instant now) {
        if (status != Status.SUSPENDED) {
            throw new IllegalStateException("Cannot reinstate member in status " + status);
        }
        if (joinedAt == null) {
            status = Status.PENDING_PAYMENT;
        } else if (expiresAt != null && expiresAt.isAfter(now)) {
            status = Status.ACTIVE;
        } else {
            status = Status.EXPIRED;
        }
    }

    public void addPoints(int delta) {
        points += delta;
    }
}
