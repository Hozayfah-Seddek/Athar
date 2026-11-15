package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import sa.cx.athar.dto.PaymentWebhookDTO;
import tools.jackson.databind.json.JsonMapper;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;

/** Verifies gateway signature (HMAC-SHA256 over the raw body) before touching membership state. */
@Service
@RequiredArgsConstructor
public class PaymentWebhookService {

    private final MembershipService membership;
    private final JsonMapper json;

    @Value("${athar.mock.payments:true}")
    private boolean mockPayments;

    @Value("${athar.payments.webhook-secret:}")
    private String webhookSecret;

    public void handle(String rawBody, String signatureHex) {
        if (!mockPayments && !validSignature(rawBody, signatureHex)) {
            throw new SecurityException("Invalid webhook signature");
        }
        PaymentWebhookDTO payload = json.readValue(rawBody, PaymentWebhookDTO.class);
        if ("paid".equalsIgnoreCase(payload.status())) {
            membership.confirmPayment(payload.reference());
        }
    }

    boolean validSignature(String rawBody, String signatureHex) {
        if (webhookSecret.isBlank() || signatureHex == null) return false;
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(webhookSecret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            byte[] expected = mac.doFinal(rawBody.getBytes(StandardCharsets.UTF_8));
            byte[] given = HexFormat.of().parseHex(signatureHex.trim().toLowerCase());
            return MessageDigest.isEqual(expected, given);
        } catch (IllegalArgumentException | GeneralSecurityException e) {
            return false;
        }
    }
}
