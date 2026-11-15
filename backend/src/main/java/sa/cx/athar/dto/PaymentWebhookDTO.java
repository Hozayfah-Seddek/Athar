package sa.cx.athar.dto;

import jakarta.validation.constraints.NotBlank;

/** Payment gateway webhook body. Adapt field names to the chosen gateway (e.g. Moyasar, HyperPay). */
public record PaymentWebhookDTO(@NotBlank String reference, @NotBlank String status) {}
