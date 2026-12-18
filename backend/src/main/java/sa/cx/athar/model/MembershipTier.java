package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "membership_tier")
@Getter
@Setter
@NoArgsConstructor
public class MembershipTier {

    public enum Status { DRAFT, PUBLISHED, ARCHIVED }

    public enum Visibility { PUBLIC, PRIVATE }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private String code;
    private String nameAr;
    private String nameEn;
    private int annualFeeHalalas;
    private int durationMonths = 12;
    private String benefitsAr;

    @Column(columnDefinition = "TEXT")
    private String cardBgImage;

    @Enumerated(EnumType.STRING)
    private Status status;

    @Enumerated(EnumType.STRING)
    private Visibility visibility;

    @Enumerated(EnumType.STRING)
    private Member.AccountType audience = Member.AccountType.INDIVIDUAL;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;
}
