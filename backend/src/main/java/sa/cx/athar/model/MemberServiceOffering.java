package sa.cx.athar.model;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** Paid or volunteer service offered by an active member in the V3 {@code member_service} table. */
@Entity
@Table(name = "member_service")
@Getter
@Setter
@NoArgsConstructor
public class MemberServiceOffering {

    public enum ServiceType { PAID, VOLUNTEER }

    public enum DeliveryMode { REMOTE, IN_PERSON, HYBRID }

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "provider_member_id", nullable = false)
    private Member provider;

    @Column(nullable = false, length = 200)
    private String title;

    private String description;

    @Enumerated(EnumType.STRING)
    @Column(name = "service_type", nullable = false, length = 20)
    private ServiceType serviceType;

    @Column(length = 80)
    private String category;

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_mode", nullable = false, length = 20)
    private DeliveryMode deliveryMode = DeliveryMode.REMOTE;

    @Column(name = "price_halalas")
    private Integer priceHalalas;

    @Column(name = "is_active", nullable = false)
    private boolean active = true;

    @Column(name = "created_at", insertable = false, updatable = false)
    private Instant createdAt;
}
