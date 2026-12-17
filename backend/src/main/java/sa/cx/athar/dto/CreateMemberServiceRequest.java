package sa.cx.athar.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import sa.cx.athar.model.MemberServiceOffering;

public record CreateMemberServiceRequest(
        @NotBlank @Size(max = 200) String title,
        @Size(max = 2000) String description,
        @NotNull MemberServiceOffering.ServiceType serviceType,
        @Size(max = 80) String category,
        MemberServiceOffering.DeliveryMode deliveryMode,
        @Min(0) Integer priceHalalas) {}
