package sa.cx.athar.dto;

import sa.cx.athar.model.MemberServiceOffering;

import java.time.Instant;
import java.util.UUID;

/** Public & member marketplace projection (Zero-PII: excludes email, phone, nationalId, and membershipNumber). */
public record MemberServiceDTO(UUID id,
                               String providerNameAr,
                               String providerNameEn,
                               String providerTierNameAr,
                               String providerLinkedinUrl,
                               String title,
                               String description,
                               String serviceType,
                               String category,
                               String deliveryMode,
                               Integer priceHalalas,
                               boolean active,
                               Instant createdAt) {

    public static MemberServiceDTO of(MemberServiceOffering o) {
        return new MemberServiceDTO(
                o.getId(),
                o.getProvider().getFullNameAr(),
                o.getProvider().getFullNameEn(),
                o.getProvider().getTier().getNameAr(),
                o.getProvider().getLinkedinUrl(),
                o.getTitle(),
                o.getDescription(),
                o.getServiceType().name(),
                o.getCategory(),
                o.getDeliveryMode() != null ? o.getDeliveryMode().name() : MemberServiceOffering.DeliveryMode.REMOTE.name(),
                o.getServiceType() == MemberServiceOffering.ServiceType.VOLUNTEER ? null : o.getPriceHalalas(),
                o.isActive(),
                o.getCreatedAt());
    }
}
