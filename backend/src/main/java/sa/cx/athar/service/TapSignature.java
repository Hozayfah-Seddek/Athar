package sa.cx.athar.service;

import sa.cx.athar.dto.TapChargeDTO;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.RoundingMode;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Currency;
import java.util.HexFormat;
import java.util.Locale;

/**
 * Tap Payments webhook hashstring computation and constant-time verification.
 * Format: x_id{id}x_amount{amount}x_currency{currency}x_gateway_reference{gateway}
 *         x_payment_reference{payment}x_status{status}x_created{transaction.created}
 */
final class TapSignature {

    private TapSignature() {}

    static String toBeHashed(TapChargeDTO charge) {
        String currency = nz(charge.currency()).toUpperCase(Locale.ROOT);
        int decimals = Currency.getInstance(currency).getDefaultFractionDigits();
        String amount = charge.amount().setScale(decimals, RoundingMode.HALF_UP).toPlainString();
        TapChargeDTO.Reference ref = charge.reference();
        TapChargeDTO.Transaction tx = charge.transaction();
        return "x_id" + nz(charge.id())
                + "x_amount" + amount
                + "x_currency" + currency
                + "x_gateway_reference" + (ref == null ? "" : nz(ref.gateway()))
                + "x_payment_reference" + (ref == null ? "" : nz(ref.payment()))
                + "x_status" + nz(charge.status())
                + "x_created" + (tx == null ? "" : nz(tx.created()));
    }

    static String sign(TapChargeDTO charge, String secretKey) {
        return HexFormat.of().formatHex(hmacSha256(toBeHashed(charge), secretKey));
    }

    static boolean verify(TapChargeDTO charge, String secretKey, String headerHex) {
        if (charge == null || charge.amount() == null || charge.currency() == null
                || secretKey == null || secretKey.isBlank()
                || headerHex == null || headerHex.isBlank()) {
            return false;
        }
        try {
            byte[] given = HexFormat.of().parseHex(headerHex.trim().toLowerCase(Locale.ROOT));
            byte[] expected = hmacSha256(toBeHashed(charge), secretKey);
            return MessageDigest.isEqual(expected, given);
        } catch (RuntimeException e) {
            return false;
        }
    }

    private static byte[] hmacSha256(String data, String secretKey) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secretKey.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HmacSHA256 unavailable", e);
        }
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
