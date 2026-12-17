package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** Tracks referral code redemption and idempotent points award on referred member activation (V13). */
@Entity
@Table(name = "referral_redemption")
@Getter
@Setter
@NoArgsConstructor
public class ReferralRedemption {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "referrer_member_id", nullable = false)
    private Member referrer;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "referred_member_id", nullable = false, unique = true)
    private Member referred;

    @Column(name = "points_awarded", nullable = false)
    private int pointsAwarded;

    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;
}
