package sa.cx.athar.service;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import sa.cx.athar.config.TapProperties;
import sa.cx.athar.dto.TapChargeDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.Payment;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/** Thin HTTP client for Tap Payments v2 Charges API. */
@Service
public class TapClient {

    private static final Pattern CHARGE_ID = Pattern.compile("^chg_[A-Za-z0-9_]{1,60}$");

    private final RestClient http;
    private final TapProperties props;

    public TapClient(RestClient tapRestClient, TapProperties props) {
        this.http = tapRestClient;
        this.props = props;
    }

    static void validateChargeId(String chargeId) {
        if (chargeId == null || !CHARGE_ID.matcher(chargeId).matches()) {
            throw new IllegalArgumentException("Invalid Tap charge id");
        }
    }

    public TapChargeDTO createCharge(Payment payment, Member member) {
        String base = stripTrailingSlash(props.publicBaseUrl());
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("amount", BigDecimal.valueOf(payment.getAmountHalalas(), 2));
        body.put("currency", payment.getCurrency());
        body.put("customer_initiated", true);
        body.put("threeDSecure", true);
        body.put("save_card", false);
        body.put("description", "عضوية أثر - " + member.getTier().getCode() + " - " + payment.getPurpose().name());
        body.put("reference", Map.of(
                "transaction", payment.getReference(),
                "order", member.getMembershipNumber()));
        body.put("metadata", Map.of("purpose", payment.getPurpose().name()));
        body.put("customer", Map.of(
                "first_name", customerName(member),
                "email", member.getEmail()));
        body.put("source", Map.of("id", props.sourceId()));
        body.put("redirect", Map.of("url", base + "/api/public/payments/return"));
        body.put("post", Map.of("url", base + "/api/public/webhooks/payments"));

        TapChargeDTO res;
        try {
            res = http.post()
                    .uri("/charges")
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + props.secretKey())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(TapChargeDTO.class);
        } catch (RestClientResponseException e) {
            throw new PaymentGatewayException("Tap charge request failed with status " + e.getStatusCode().value());
        } catch (RestClientException e) {
            throw new PaymentGatewayException("Tap charge request failed");
        }

        if (res == null || res.id() == null || res.id().isBlank()
                || res.transaction() == null || res.transaction().url() == null || res.transaction().url().isBlank()) {
            throw new PaymentGatewayException("Tap charge response missing id or checkout URL");
        }
        return res;
    }

    public TapChargeDTO retrieveCharge(String chargeId) {
        validateChargeId(chargeId);
        TapChargeDTO res;
        try {
            res = http.get()
                    .uri("/charges/{id}", chargeId)
                    .header(HttpHeaders.AUTHORIZATION, "Bearer " + props.secretKey())
                    .retrieve()
                    .body(TapChargeDTO.class);
        } catch (RestClientResponseException e) {
            throw new PaymentGatewayException("Tap retrieve charge failed with status " + e.getStatusCode().value());
        } catch (RestClientException e) {
            throw new PaymentGatewayException("Tap retrieve charge failed");
        }

        if (res == null || res.id() == null || res.id().isBlank()) {
            throw new PaymentGatewayException("Tap retrieve charge response missing id");
        }
        return res;
    }

    private static String customerName(Member m) {
        return (m.getFullNameEn() != null && !m.getFullNameEn().isBlank())
                ? m.getFullNameEn().trim()
                : m.getFullNameAr().trim();
    }

    private static String stripTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }
}
