package sa.cx.athar.dto;

/** Result of starting a payment checkout (join or renewal). {@code checkoutUrl} is null in mock/free mode. */
public record PaymentCheckoutDTO(String reference, String status, String checkoutUrl) {}
