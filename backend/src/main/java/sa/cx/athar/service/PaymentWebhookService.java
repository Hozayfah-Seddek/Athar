package sa.cx.athar.service;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sa.cx.athar.config.TapProperties;
import sa.cx.athar.dto.TapChargeDTO;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.util.NoSuchElementException;

/** Verifies Tap webhook hashstring or retrieves authoritative charge status on browser return. */
@Service
@RequiredArgsConstructor
public class PaymentWebhookService {

    private final TapProperties props;
    private final JsonMapper json;
    private final PaymentService payments;
    private final TapClient tap;

    @Transactional
    public void handleWebhook(String rawBody, String hashstring) {
        if (rawBody == null || rawBody.isBlank()) {
            throw new IllegalArgumentException("Empty webhook body");
        }
        TapChargeDTO charge;
        try {
            charge = json.readValue(rawBody, TapChargeDTO.class);
        } catch (JacksonException e) {
            throw new IllegalArgumentException("Malformed webhook JSON");
        }
        if (charge == null) {
            throw new IllegalArgumentException("Malformed webhook JSON");
        }
        if (!props.mockMode() && !TapSignature.verify(charge, props.secretKey(), hashstring)) {
            throw new SecurityException("Invalid Tap webhook hashstring");
        }
        payments.apply(charge);
    }

    @Transactional
    public PaymentService.Outcome handleReturn(String tapId) {
        TapClient.validateChargeId(tapId);
        if (props.mockMode()) {
            throw new NoSuchElementException("Hosted checkout return is disabled in mock mode");
        }
        TapChargeDTO charge = tap.retrieveCharge(tapId);
        if (charge == null || !tapId.equals(charge.id())) {
            throw new SecurityException("Tap charge id mismatch");
        }
        return payments.apply(charge)
                .orElseThrow(() -> new NoSuchElementException("Unknown Tap charge: " + tapId));
    }
}
