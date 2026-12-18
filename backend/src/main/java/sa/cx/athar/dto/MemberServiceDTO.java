package sa.cx.athar.dto;

import sa.cx.athar.model.MemberServiceOffering;

import java.time.Instant;
import java.util.UUID;

/** Public & member marketplace projection (Zero-PII: excludes email, phone, nationalId, and membershipNumber). */
public record MemberServiceDTO(UUID id,
                               String providerNameAr,
                               String providerNameEn,
                               String providerOrganizationName,
                               String providerTierNameAr,
                               String providerLinkedinUrl,
                               String title,
                               String description,
                               String serviceType,
                               String category,
                               String deliveryMode,
                               Integer priceHalalas,
                               boolean active,
                               String approvalStatus,
                               String rejectionReason,
                               Instant reviewedAt,
                               Instant createdAt,
                               long version) {

    public MemberServiceDTO(UUID id, String providerNameAr, String providerNameEn, String providerOrganizationName,
                            String providerTierNameAr, String providerLinkedinUrl, String title, String description,
                            String serviceType, String category, String deliveryMode, Integer priceHalalas,
                            boolean active, String approvalStatus, String rejectionReason, Instant reviewedAt,
                            Instant createdAt) {
        this(id, providerNameAr, providerNameEn, providerOrganizationName, providerTierNameAr, providerLinkedinUrl,
                title, description, serviceType, category, deliveryMode, priceHalalas, active, approvalStatus,
                rejectionReason, reviewedAt, createdAt, 0L);
    }

    public static MemberServiceDTO of(MemberServiceOffering o) {
        String orgName = o.getProvider().getOrganization() != null
                ? o.getProvider().getOrganization().getCompanyName()
                : null;
        return new MemberServiceDTO(
                o.getId(),
                o.getProvider().getFullNameAr(),
                o.getProvider().getFullNameEn(),
                orgName,
                o.getProvider().getTier().getNameAr(),
                o.getProvider().getLinkedinUrl(),
                o.getTitle(),
                o.getDescription(),
                o.getServiceType().name(),
                o.getCategory(),
                o.getDeliveryMode() != null ? o.getDeliveryMode().name() : MemberServiceOffering.DeliveryMode.REMOTE.name(),
                o.getServiceType() == MemberServiceOffering.ServiceType.VOLUNTEER ? null : o.getPriceHalalas(),
                o.isActive(),
                o.getApprovalStatus() != null ? o.getApprovalStatus().name() : MemberServiceOffering.ApprovalStatus.PENDING.name(),
                o.getRejectionReason(),
                o.getReviewedAt(),
                o.getCreatedAt(),
                o.getVersion());
    }
}
