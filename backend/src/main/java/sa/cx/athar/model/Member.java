package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

/**
 * Member aggregate. Owns the membership state machine:
 * PENDING_REVIEW -> PENDING_PAYMENT -> ACTIVE -> GRACE_PERIOD / EXPIRED -> (renew) ACTIVE;
 * PENDING_REVIEW -> REJECTED; any non-rejected -> SUSPENDED (staff action).
 */
@Entity
@Table(name = "member")
@Getter
@Setter
@NoArgsConstructor
public class Member {

    public enum Status { PENDING_REVIEW, PENDING_PAYMENT, ACTIVE, GRACE_PERIOD, EXPIRED, SUSPENDED, REJECTED }

    public enum Role { MEMBER, STAFF }

    public enum Gender { MALE, FEMALE }

    public enum AccountType { INDIVIDUAL, COMPANY }

    public enum WelcomePostStatus { NOT_APPLICABLE, SCHEDULED, PUBLISHED }

    static final Duration TERM = Duration.ofDays(365);
    public static final Duration GRACE_WINDOW = Duration.ofDays(30);
    private static final ZoneId RIYADH = ZoneId.of("Asia/Riyadh");
    private static final SecureRandom REFERRAL_RANDOM = new SecureRandom();
    private static final char[] REFERRAL_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".toCharArray();

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Version
    private long version;

    private String membershipNumber;
    private String firstNameAr;
    private String lastNameAr;
    private String fullNameAr;
    private String firstNameEn;
    private String lastNameEn;
    private String fullNameEn;
    private String nationalId;
    private LocalDate birthDate;

    @Enumerated(EnumType.STRING)
    private Gender gender;

    private String email;
    private String phone;
    private boolean isMobileVerified;
    private String passwordHash;

    @Enumerated(EnumType.STRING)
    private Role role = Role.MEMBER;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tier_id")
    private MembershipTier tier;

    @Enumerated(EnumType.STRING)
    private Status status = Status.PENDING_PAYMENT;

    @Enumerated(EnumType.STRING)
    private Status suspendedFromStatus;

    private String statusReason;

    @Enumerated(EnumType.STRING)
    private AccountType accountType = AccountType.INDIVIDUAL;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "organization_id")
    private Organization organization;

    private boolean agreedPrivacy;
    private boolean agreedTerms;
    private boolean newsletterOptIn;

    private String paymentReference;
    private String qrToken;
    private String qoyodCustomerId;
    private int points;
    private Instant joinedAt;
    private Instant expiresAt;
    private String linkedinUrl;
    private String photoUrl;

    @Enumerated(EnumType.STRING)
    private WelcomePostStatus welcomePostStatus = WelcomePostStatus.NOT_APPLICABLE;

    private LocalDate welcomePostScheduledFor;
    private UUID welcomeCardToken;

    /** ponytail: stored as BYTEA so PNGs persist across Replit/K3s redeploys without a bucket; move to S3/R2 when volume grows. */
    @Basic(fetch = FetchType.LAZY)
    private byte[] welcomeCardPng;

    private String bufferPostIds;
    private long paymentSequence;

    @Column(name = "referral_code", length = 20, unique = true)
    private String referralCode;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;

    @ElementCollection
    @CollectionTable(name = "member_badge", joinColumns = @JoinColumn(name = "member_id"))
    @Column(name = "badge")
    private Set<String> badges = new HashSet<>();

    /** Shared per-member monotonic payment sequence (called while holding the member row lock). */
    public long nextPaymentOrder() {
        return ++this.paymentSequence;
    }

    /** Payment confirmed for a new or lapsed membership. */
    public void activate(Instant now) {
        if (status != Status.PENDING_PAYMENT && status != Status.EXPIRED && status != Status.GRACE_PERIOD) {
            throw new IllegalStateException("Cannot activate member in status " + status);
        }
        status = Status.ACTIVE;
        if (joinedAt == null) joinedAt = now;
        if (referralCode == null) referralCode = generateReferralCode();
        expiresAt = now.plus(resolvedTerm(now));
    }

    /** Renewal extends from the current expiry if still valid, otherwise from now. */
    public void renew(Instant now) {
        if (status != Status.ACTIVE && status != Status.EXPIRED && status != Status.GRACE_PERIOD) {
            throw new IllegalStateException("Cannot renew member in status " + status);
        }
        Instant base = (expiresAt != null && expiresAt.isAfter(now)) ? expiresAt : now;
        expiresAt = base.plus(resolvedTerm(base));
        status = Status.ACTIVE;
    }

    private Duration resolvedTerm(Instant from) {
        if (tier == null || tier.getDurationMonths() <= 0 || tier.getDurationMonths() == 12) {
            return TERM;
        }
        return Duration.between(from, from.atZone(RIYADH).plusMonths(tier.getDurationMonths()).toInstant());
    }

    public void expire() {
        if (status != Status.ACTIVE && status != Status.GRACE_PERIOD) {
            throw new IllegalStateException("Cannot expire member in status " + status);
        }
        status = Status.EXPIRED;
    }

    /** Staff approved the application: applicant may now pay. */
    public void approve() {
        if (status != Status.PENDING_REVIEW) {
            throw new IllegalStateException("Cannot approve member in status " + status);
        }
        status = Status.PENDING_PAYMENT;
    }

    /** Staff rejected the application. Terminal; login disabled. */
    public void reject() {
        if (status != Status.PENDING_REVIEW) {
            throw new IllegalStateException("Cannot reject member in status " + status);
        }
        status = Status.REJECTED;
    }

    /** Staff action: blocks login (SecurityConfig disables SUSPENDED and REJECTED accounts). */
    public void suspend() {
        if (status == Status.SUSPENDED || status == Status.REJECTED) {
            throw new IllegalStateException("Cannot suspend member in status " + status);
        }
        suspendedFromStatus = status;
        status = Status.SUSPENDED;
    }

    /** Staff action: lifts a suspension back to PENDING_REVIEW if unapproved, otherwise from dates. */
    public void reinstate(Instant now) {
        if (status != Status.SUSPENDED) {
            throw new IllegalStateException("Cannot reinstate member in status " + status);
        }
        Status previous = suspendedFromStatus;
        suspendedFromStatus = null;
        if (previous == Status.PENDING_REVIEW) {
            status = Status.PENDING_REVIEW;
        } else if (joinedAt == null) {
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

    public static String generateReferralCode() {
        StringBuilder sb = new StringBuilder(10);
        sb.append("REF-");
        for (int i = 0; i < 6; i++) {
            sb.append(REFERRAL_ALPHABET[REFERRAL_RANDOM.nextInt(REFERRAL_ALPHABET.length)]);
        }
        return sb.toString();
    }
}
