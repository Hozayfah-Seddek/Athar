package sa.cx.athar.service;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import sa.cx.athar.dto.TapChargeDTO;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Tap webhook hashstring, per https://developers.tap.company/docs/webhook ("Validate the webhook (hashstring)"):
 * HMAC-SHA256(secretKey, "x_id{id}x_amount{amount}x_currency{currency}x_gateway_reference{reference.gateway}
 * x_payment_reference{reference.payment}x_status{status}x_created{transaction.created}"),
 * amount rounded to the currency's ISO decimals. Expected hashes were computed independently with Python's hmac.
 */
class TapSignatureTest {

    private static final String DOC_KEY = "sk_test_XKokBfNWv6FIYuTMg5sLPjhJ"; // public example key from Tap docs
    private static final String KEY = "sk_test_athar";

    private final JsonMapper json = JsonMapper.builder().build();

    private static TapChargeDTO charge(String id, String amount, String currency, String status,
                                       String gateway, String payment, String created) {
        return new TapChargeDTO(id, new BigDecimal(amount), currency, status,
                new TapChargeDTO.Reference(null, null, gateway, payment),
                new TapChargeDTO.Transaction(null, created));
    }

    private static TapChargeDTO sar() {
        return charge("chg_TS01A1234567", "150.00", "SAR", "CAPTURED", "GW123", "PAY456", "1763370000000");
    }

    private static final String SAR_HASH = "621d123033ca9ebe8dd708e1b77d6a59440531837eb4d0c567548c25903a1591";

    @Test
    void stringToHashFollowsTapDocsFieldOrderAndPrefixes() {
        assertThat(TapSignature.toBeHashed(sar())).isEqualTo(
                "x_idchg_TS01A1234567x_amount150.00x_currencySARx_gateway_referenceGW123"
                        + "x_payment_referencePAY456x_statusCAPTUREDx_created1763370000000");
    }

    @Test
    void knownAnswer_sar() {
        assertThat(TapSignature.sign(sar(), KEY)).isEqualTo(SAR_HASH);
    }

    @Test
    void knownAnswer_realPayloadFromTapDocs_jsonNumber1Point0BecomesAmount1Point00() throws IOException {
        String body = new String(getClass().getResourceAsStream("/tap/webhook-charge-captured.json").readAllBytes(),
                StandardCharsets.UTF_8);
        TapChargeDTO c = json.readValue(body, TapChargeDTO.class);

        assertThat(TapSignature.toBeHashed(c)).isEqualTo(
                "x_idchg_TS05A4120230736x9K22710693x_amount1.00x_currencySARx_gateway_reference"
                        + "mada_pg70983e7a-a686-40ba-83e2-c5e9f4074fe5x_payment_reference4327230736106619650"
                        + "x_statusCAPTUREDx_created1698392202943");
        assertThat(TapSignature.sign(c, DOC_KEY))
                .isEqualTo("a5335ad4bf54b5304821eba79c74943daba772b7cae882d743257868698639f5");
    }

    @Test
    void knownAnswer_threeDecimalCurrencyKeepsThreeDecimals() throws IOException {
        String body = new String(getClass().getResourceAsStream("/tap/retrieve-charge-cancelled-bhd.json")
                .readAllBytes(), StandardCharsets.UTF_8);
        TapChargeDTO c = json.readValue(body, TapChargeDTO.class);

        assertThat(TapSignature.toBeHashed(c)).contains("x_amount1.000x_currencyBHD");
        assertThat(TapSignature.sign(c, DOC_KEY))
                .isEqualTo("c012c2fd863ecf67c4687d52aa5714f415d961de26161927fcfd53b0ca56af09");
    }

    @Test
    void missingGatewayAndPaymentReferencesHashAsEmptyStrings_perTapDocs() {
        TapChargeDTO nulls = new TapChargeDTO("chg_TS09Z0000", new BigDecimal("12.5"), "SAR", "FAILED",
                null, new TapChargeDTO.Transaction(null, "1763370000001"));
        String expected = "33c4434f807ef45c7626aba25e4cef31ba1686a66376720e73ee9ea58767adb2";

        assertThat(TapSignature.toBeHashed(nulls)).isEqualTo(
                "x_idchg_TS09Z0000x_amount12.50x_currencySARx_gateway_referencex_payment_reference"
                        + "x_statusFAILEDx_created1763370000001");
        assertThat(TapSignature.sign(nulls, KEY)).isEqualTo(expected);
        assertThat(TapSignature.verify(nulls, KEY, expected)).isTrue();
    }

    @Test
    void amountScaleDoesNotMatter_150_150Point0_150Point00_allVerify() {
        for (String a : new String[]{"150", "150.0", "150.00", "1.5E+2"}) {
            TapChargeDTO c = charge("chg_TS01A1234567", a, "SAR", "CAPTURED", "GW123", "PAY456", "1763370000000");
            assertThat(TapSignature.verify(c, KEY, SAR_HASH)).as("amount %s", a).isTrue();
        }
    }

    @Test
    void verifyAcceptsExactHashUppercaseAndSurroundingWhitespace() {
        assertThat(TapSignature.verify(sar(), KEY, SAR_HASH)).isTrue();
        assertThat(TapSignature.verify(sar(), KEY, SAR_HASH.toUpperCase())).isTrue();
        assertThat(TapSignature.verify(sar(), KEY, "  " + SAR_HASH + "\n")).isTrue();
    }

    @Test
    void verifyRejectsWrongKey() {
        assertThat(TapSignature.verify(sar(), "sk_test_other", SAR_HASH)).isFalse();
    }

    @Test
    void tamperingWithAnySignedFieldBreaksVerification() {
        assertThat(TapSignature.verify(charge("chg_TS01A1234568", "150.00", "SAR", "CAPTURED", "GW123", "PAY456",
                "1763370000000"), KEY, SAR_HASH)).as("id").isFalse();
        assertThat(TapSignature.verify(charge("chg_TS01A1234567", "1.50", "SAR", "CAPTURED", "GW123", "PAY456",
                "1763370000000"), KEY, SAR_HASH)).as("amount").isFalse();
        assertThat(TapSignature.verify(charge("chg_TS01A1234567", "150.00", "USD", "CAPTURED", "GW123", "PAY456",
                "1763370000000"), KEY, SAR_HASH)).as("currency").isFalse();
        assertThat(TapSignature.verify(charge("chg_TS01A1234567", "150.00", "SAR", "FAILED", "GW123", "PAY456",
                "1763370000000"), KEY, SAR_HASH)).as("status").isFalse();
        assertThat(TapSignature.verify(charge("chg_TS01A1234567", "150.00", "SAR", "CAPTURED", "GW999", "PAY456",
                "1763370000000"), KEY, SAR_HASH)).as("gateway").isFalse();
        assertThat(TapSignature.verify(charge("chg_TS01A1234567", "150.00", "SAR", "CAPTURED", "GW123", "PAY999",
                "1763370000000"), KEY, SAR_HASH)).as("payment").isFalse();
        assertThat(TapSignature.verify(charge("chg_TS01A1234567", "150.00", "SAR", "CAPTURED", "GW123", "PAY456",
                "1763370000001"), KEY, SAR_HASH)).as("created").isFalse();
    }

    @Test
    void oneFlippedHexCharacterIsRejected() {
        char last = SAR_HASH.charAt(SAR_HASH.length() - 1);
        String flipped = SAR_HASH.substring(0, SAR_HASH.length() - 1) + (last == '0' ? '1' : '0');
        assertThat(TapSignature.verify(sar(), KEY, flipped)).isFalse();
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "   ", "zz", "not-hex-at-all!", "621d1230", "abc", SAR_HASH + "00"})
    void malformedOrWrongLengthHeadersReturnFalseAndNeverThrow(String header) {
        assertThat(TapSignature.verify(sar(), KEY, header)).isFalse();
    }

    @Test
    void nullHeaderIsRejected() {
        assertThat(TapSignature.verify(sar(), KEY, null)).isFalse();
    }

    @Test
    void blankSecretNeverVerifies_evenWithTheHashOfAnEmptyKey() {
        // An attacker who knows the key is empty could forge a valid HMAC; blank key must hard-fail.
        // Hashes below computed with Python: hmac.new(b'' / b'   ', <string to hash>, sha256).
        String forgedWithEmptyKey = "ee76a5911764e50b64a6eb072a77431dad120cc2702237dcf24376c9bf9ea0b0";
        String forgedWithBlankKey = "15f83b8ffb9241a49b0ebcbcf510b30d13255cdf621ae7c2a1bec1fc39434587";
        assertThat(TapSignature.verify(sar(), "", forgedWithEmptyKey)).isFalse();
        assertThat(TapSignature.verify(sar(), "   ", forgedWithBlankKey)).isFalse();
        assertThat(TapSignature.verify(sar(), null, SAR_HASH)).isFalse();
    }
}
