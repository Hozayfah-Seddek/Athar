package sa.cx.athar.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import sa.cx.athar.config.TapProperties;
import sa.cx.athar.dto.TapChargeDTO;
import sa.cx.athar.model.Payment;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.NoSuchElementException;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class PaymentWebhookServiceTest {

    private static final String KEY = "sk_test_athar";
    private static final String DOC_KEY = "sk_test_XKokBfNWv6FIYuTMg5sLPjhJ";
    /** Python-computed: see TapSignatureTest. Signs id/150.00/SAR/GW123/PAY456/CAPTURED/created. */
    private static final String SAR_HASH = "621d123033ca9ebe8dd708e1b77d6a59440531837eb4d0c567548c25903a1591";
    private static final String DOC_HASH = "a5335ad4bf54b5304821eba79c74943daba772b7cae882d743257868698639f5";

    private static final String BODY = """
            {"id":"chg_TS01A1234567","object":"charge","status":"CAPTURED","amount":150.00,"currency":"SAR",
             "transaction":{"created":"1763370000000","url":"https://x"},
             "reference":{"gateway":"GW123","payment":"PAY456","transaction":"ref-1"}}""";

    private final JsonMapper json = JsonMapper.builder().build();
    private PaymentService payments;
    private TapClient tap;
    private PaymentWebhookService live;
    private PaymentWebhookService mockMode;

    @BeforeEach
    void setUp() {
        payments = mock(PaymentService.class);
        tap = mock(TapClient.class);
        live = new PaymentWebhookService(props(false, KEY), json, payments, tap);
        mockMode = new PaymentWebhookService(props(true, null), json, payments, tap);
        when(payments.apply(any())).thenReturn(Optional.of(
                new PaymentService.Outcome(Payment.Purpose.JOIN, Payment.Status.CAPTURED)));
    }

    private static TapProperties props(boolean mock, String key) {
        return new TapProperties(mock, key, "https://api.tap.company/v2", "https://athar.example", "src_all");
    }

    // ---------- webhook ----------

    @Test
    void validSignature_appliesParsedCharge() {
        live.handleWebhook(BODY, SAR_HASH);

        ArgumentCaptor<TapChargeDTO> c = ArgumentCaptor.forClass(TapChargeDTO.class);
        verify(payments).apply(c.capture());
        assertThat(c.getValue().id()).isEqualTo("chg_TS01A1234567");
        assertThat(c.getValue().status()).isEqualTo("CAPTURED");
        assertThat(c.getValue().amount()).isEqualByComparingTo("150");
        assertThat(c.getValue().currency()).isEqualTo("SAR");
    }

    @Test
    void signatureCoversTheParsedFields_notTheRawBytes_soReformattedBodiesStillVerify() {
        String reordered = "{\n  \"transaction\": {\"created\": \"1763370000000\"},\n  \"currency\": \"SAR\",\n"
                + "  \"status\": \"CAPTURED\",\n  \"reference\": {\"payment\": \"PAY456\", \"gateway\": \"GW123\"},\n"
                + "  \"amount\": 150.0,\n  \"id\": \"chg_TS01A1234567\"\n}";
        live.handleWebhook(reordered, SAR_HASH);
        verify(payments).apply(any());
    }

    @Test
    void realTapDocsPayloadWithManyExtraFields_verifiesWithDocsExampleKey() throws IOException {
        String body = new String(getClass().getResourceAsStream("/tap/webhook-charge-captured.json").readAllBytes(),
                StandardCharsets.UTF_8);
        PaymentWebhookService svc = new PaymentWebhookService(props(false, DOC_KEY), json, payments, tap);

        svc.handleWebhook(body, DOC_HASH);

        ArgumentCaptor<TapChargeDTO> c = ArgumentCaptor.forClass(TapChargeDTO.class);
        verify(payments).apply(c.capture());
        assertThat(c.getValue().id()).isEqualTo("chg_TS05A4120230736x9K22710693");
    }

    @Test
    void wrongSignature_isRejected_andNothingIsApplied() {
        String bad = SAR_HASH.substring(0, 63) + (SAR_HASH.endsWith("1") ? "2" : "1");
        assertThatThrownBy(() -> live.handleWebhook(BODY, bad)).isInstanceOf(SecurityException.class);
        verifyNoInteractions(payments);
    }

    @Test
    void missingOrBlankSignature_isRejectedInLiveMode() {
        assertThatThrownBy(() -> live.handleWebhook(BODY, null)).isInstanceOf(SecurityException.class);
        assertThatThrownBy(() -> live.handleWebhook(BODY, "")).isInstanceOf(SecurityException.class);
        verifyNoInteractions(payments);
    }

    @Test
    void validSignatureForOneBody_cannotBeReplayedOnATamperedBody() {
        String tamperedAmount = BODY.replace("150.00", "1.00");
        String tamperedStatus = BODY.replace("CAPTURED", "FAILED");
        String tamperedId = BODY.replace("chg_TS01A1234567", "chg_TS01A9999999");
        for (String body : new String[]{tamperedAmount, tamperedStatus, tamperedId}) {
            assertThatThrownBy(() -> live.handleWebhook(body, SAR_HASH)).isInstanceOf(SecurityException.class);
        }
        verifyNoInteractions(payments);
    }

    @Test
    void signatureFromAnotherKeyIsRejected() {
        PaymentWebhookService other = new PaymentWebhookService(props(false, "sk_test_other"), json, payments, tap);
        assertThatThrownBy(() -> other.handleWebhook(BODY, SAR_HASH)).isInstanceOf(SecurityException.class);
        verifyNoInteractions(payments);
    }

    @Test
    void malformedJson_isABadRequest_notAServerError_andNothingApplied() {
        assertThatThrownBy(() -> live.handleWebhook("this is not json", SAR_HASH))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> live.handleWebhook("[1,2,3]", SAR_HASH)).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(payments);
    }

    @Test
    void emptyBody_isABadRequest() {
        assertThatThrownBy(() -> live.handleWebhook("", SAR_HASH)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> live.handleWebhook(null, SAR_HASH)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> mockMode.handleWebhook("  ", null)).isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(payments);
    }

    @Test
    void mockMode_acceptsUnsignedWebhook() {
        mockMode.handleWebhook(BODY, null);
        verify(payments).apply(any());
    }

    @Test
    void liveMode_doesNotFallBackToMock_evenIfAnUnsignedBodyLooksValid() {
        assertThatThrownBy(() -> live.handleWebhook(BODY, null)).isInstanceOf(SecurityException.class);
    }

    @Test
    void unknownChargeIsNotAnError_soTapStopsRetrying() {
        when(payments.apply(any())).thenReturn(Optional.empty());
        live.handleWebhook(BODY, SAR_HASH); // must not throw
    }

    @Test
    void integrityFailureFromApplyPropagates() {
        when(payments.apply(any())).thenThrow(new SecurityException("amount mismatch"));
        assertThatThrownBy(() -> live.handleWebhook(BODY, SAR_HASH)).isInstanceOf(SecurityException.class);
    }

    // ---------- browser return (?tap_id=...) ----------

    private static TapChargeDTO charge(String id) {
        return Fixtures.charge(id, "150.00", "SAR", "CAPTURED");
    }

    @Test
    void return_retrievesTheChargeFromTapAndAppliesIt_trustingNothingFromTheBrowserButTheId() {
        when(tap.retrieveCharge("chg_TS01A1234567")).thenReturn(charge("chg_TS01A1234567"));

        PaymentService.Outcome out = live.handleReturn("chg_TS01A1234567");

        assertThat(out).isEqualTo(new PaymentService.Outcome(Payment.Purpose.JOIN, Payment.Status.CAPTURED));
        verify(tap).retrieveCharge("chg_TS01A1234567");
        verify(payments).apply(any(TapChargeDTO.class));
    }

    @Test
    void return_withMalformedChargeId_isRejectedBeforeAnyCallToTap() {
        for (String bad : new String[]{"../customers/x", "cus_123", "chg_1/../x", "chg_1?a=b", "", "  ", null}) {
            assertThatThrownBy(() -> live.handleReturn(bad)).as(String.valueOf(bad))
                    .isInstanceOf(IllegalArgumentException.class);
        }
        verifyNoInteractions(tap);
        verifyNoInteractions(payments);
    }

    @Test
    void return_whenTapAnswersWithADifferentCharge_isRejected() {
        when(tap.retrieveCharge("chg_TS01A1234567")).thenReturn(charge("chg_OTHER"));
        assertThatThrownBy(() -> live.handleReturn("chg_TS01A1234567")).isInstanceOf(SecurityException.class);
        verify(payments, never()).apply(any());
    }

    @Test
    void return_forUnknownCharge_isNotFound() {
        when(tap.retrieveCharge("chg_TS01A1234567")).thenReturn(charge("chg_TS01A1234567"));
        when(payments.apply(any())).thenReturn(Optional.empty());
        assertThatThrownBy(() -> live.handleReturn("chg_TS01A1234567")).isInstanceOf(NoSuchElementException.class);
    }

    @Test
    void return_gatewayFailurePropagates() {
        when(tap.retrieveCharge("chg_TS01A1234567")).thenThrow(new PaymentGatewayException("Tap returned 502"));
        assertThatThrownBy(() -> live.handleReturn("chg_TS01A1234567")).isInstanceOf(PaymentGatewayException.class);
        verify(payments, never()).apply(any());
    }

    @Test
    void return_inMockMode_hasNoHostedCheckout_soItNeverTalksToTap() {
        assertThatThrownBy(() -> mockMode.handleReturn("chg_TS01A1234567")).isInstanceOf(NoSuchElementException.class);
        verifyNoInteractions(tap);
    }
}
