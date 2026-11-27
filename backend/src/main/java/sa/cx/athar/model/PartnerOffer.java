package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Partner offer displayed inside the authenticated member portal. */
@Entity
@Table(name = "partner_offer")
@Getter
@Setter
@NoArgsConstructor
public class PartnerOffer {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    private String partnerNameAr;
    private String titleAr;
    private String descriptionAr;
    private String discountCode;
    private String minTierCode;

    @Column(name = "is_active")
    private boolean active = true;

    private LocalDate expiresAt;

    @Column(insertable = false, updatable = false)
    private Instant createdAt;
}
