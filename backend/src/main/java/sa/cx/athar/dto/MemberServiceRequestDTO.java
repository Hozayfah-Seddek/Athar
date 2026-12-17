package sa.cx.athar.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import sa.cx.athar.model.MemberServiceRequest;

import java.time.Instant;
import java.util.UUID;

public record MemberServiceRequestDTO(UUID id,
                                      UUID serviceId,
                                      String serviceTitle,
                                      String serviceType,
                                      String providerNameAr,
                                      String providerLinkedinUrl,
                                      String requesterNameAr,
                                      String requesterTierNameAr,
                                      String requesterLinkedinUrl,
                                      String message,
                                      String status,
                                      String myRole,
                                      Instant createdAt) {

    public record Create(@NotBlank @Size(max = 1000) String message) {}

    public record UpdateStatus(@NotNull MemberServiceRequest.Status status) {}

    public static MemberServiceRequestDTO of(MemberServiceRequest r, UUID viewerMemberId) {
        boolean isProvider = r.getService().getProvider().getId().equals(viewerMemberId);
        return new MemberServiceRequestDTO(
                r.getId(),
                r.getService().getId(),
                r.getService().getTitle(),
                r.getService().getServiceType().name(),
                r.getService().getProvider().getFullNameAr(),
                r.getService().getProvider().getLinkedinUrl(),
                r.getRequester().getFullNameAr(),
                r.getRequester().getTier().getNameAr(),
                r.getRequester().getLinkedinUrl(),
                r.getMessage(),
                r.getStatus().name(),
                isProvider ? "PROVIDER" : "REQUESTER",
                r.getCreatedAt());
    }
}
