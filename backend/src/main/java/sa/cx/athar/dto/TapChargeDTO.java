package sa.cx.athar.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;

/** Tap Payments V2 Charge object (shared by Create/Retrieve responses and webhook POST body). */
@JsonIgnoreProperties(ignoreUnknown = true)
public record TapChargeDTO(
        String id,
        BigDecimal amount,
        String currency,
        String status,
        Reference reference,
        Transaction transaction) {

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Reference(String transaction, String order, String gateway, String payment) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Transaction(String url, String created) {}
}
