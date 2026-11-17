package sa.cx.athar.service;

/** Thrown when Tap Payments rejects a request or is unreachable. Message never carries raw gateway bodies or PII. */
public class PaymentGatewayException extends RuntimeException {
    public PaymentGatewayException(String message) {
        super(message);
    }
}
