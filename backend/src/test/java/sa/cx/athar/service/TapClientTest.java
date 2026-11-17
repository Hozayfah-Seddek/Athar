package sa.cx.athar.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.web.client.RestClient;
import org.springframework.test.web.client.MockRestServiceServer;
import sa.cx.athar.config.TapProperties;
import sa.cx.athar.dto.TapChargeDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.Payment;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.jsonPath;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withServerError;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withStatus;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

/** Request/response shapes follow https://developers.tap.company/reference/create-a-charge and retrieve-a-charge. */
class TapClientTest {

    private static final String BASE = "https://api.tap.company/v2";
    private static final String KEY = "sk_test_XKokBfNWv6FIYuTMg5sLPjhJ";

    private MockRestServiceServer server;
    private TapClient client;

    @BeforeEach
    void setUp() {
        client = clientFor("https://athar.example");
    }

    private TapClient clientFor(String publicBase) {
        TapProperties props = new TapProperties(false, KEY, BASE, publicBase, "src_all");
        RestClient.Builder builder = RestClient.builder().baseUrl(BASE);
        server = MockRestServiceServer.bindTo(builder).build();
        return new TapClient(builder.build(), props);
    }

    private static Member member(String nameEn) {
        Member m = Fixtures.member(5, Member.Status.PENDING_PAYMENT, Fixtures.tier("GOLD", 12345));
        m.setFullNameEn(nameEn);
        return m;
    }

    private static Payment payment(Member m, Payment.Purpose purpose, int halalas) {
        return Payment.create(m, purpose, halalas, "ref-abc-123");
    }

    private static final String CREATE_OK = """
            {"id":"chg_TS01A1234567","object":"charge","status":"INITIATED","amount":123.45,"currency":"SAR",
            "transaction":{"created":"1763370000000","url":"https://checkout.tap.company/v2/gosecure/abc",
                            "timezone":"UTC+03:00","expiry":{"period":30,"type":"MINUTE"}},
            "reference":{"transaction":"ref-abc-123","order":"ATH-00000005"},
            "redirect":{"status":"PENDING","url":"https://athar.example/api/public/payments/return"}}""";

    @Test
    void createChargePostsToChargesWithBearerKeyAndJson() {
        server.expect(requestTo(BASE + "/charges"))
                .andExpect(method(HttpMethod.POST))
                .andExpect(header("Authorization", "Bearer " + KEY))
                .andExpect(header("Content-Type", org.hamcrest.Matchers.startsWith("application/json")))
                .andRespond(withSuccess(CREATE_OK, MediaType.APPLICATION_JSON));

        client.createCharge(payment(member("Hozayfah"), Payment.Purpose.JOIN, 12345), member("Hozayfah"));
        server.verify();
    }

    @Test
    void createChargeBodyMatchesTapDocs() {
        Member m = member("Hozayfah");
        server.expect(requestTo(BASE + "/charges"))
                // 12345 halalas -> exactly 123.45 SAR; never 12345, never a float artefact
                .andExpect(jsonPath("$.amount").value(123.45))
                .andExpect(jsonPath("$.currency").value("SAR"))
                .andExpect(jsonPath("$.customer_initiated").value(true))
                .andExpect(jsonPath("$.threeDSecure").value(true))
                .andExpect(jsonPath("$.save_card").value(false))
                .andExpect(jsonPath("$.source.id").value("src_all"))
                .andExpect(jsonPath("$.reference.transaction").value("ref-abc-123"))
                .andExpect(jsonPath("$.reference.order").value("ATH-00000005"))
                .andExpect(jsonPath("$.metadata.purpose").value("RENEW"))
                .andExpect(jsonPath("$.description").isNotEmpty())
                .andExpect(jsonPath("$.customer.first_name").value("Hozayfah"))
                .andExpect(jsonPath("$.customer.email").value("member5@example.com"))
                .andExpect(jsonPath("$.redirect.url").value("https://athar.example/api/public/payments/return"))
                .andExpect(jsonPath("$.post.url").value("https://athar.example/api/public/webhooks/payments"))
                .andRespond(withSuccess(CREATE_OK, MediaType.APPLICATION_JSON));

        client.createCharge(payment(m, Payment.Purpose.RENEW, 12345), m);
        server.verify();
    }

    @Test
    void amountConversionIsExactForAwkwardHalalaValues() {
        Member m = member("Hozayfah");
        // 1 halala = 0.01 SAR, 10 = 0.10 (Tap minimum), 10000007 = 100000.07 (a float would drift)
        for (int halalas : new int[]{10, 1, 10000007}) {
            TapClient local = clientFor("https://athar.example");
            String expected = new java.math.BigDecimal(halalas).movePointLeft(2).toPlainString();
            server.expect(requestTo(BASE + "/charges"))
                    .andExpect(content().string(org.hamcrest.Matchers.containsString("\"amount\":" + expected)))
                    .andRespond(withSuccess(CREATE_OK, MediaType.APPLICATION_JSON));
            local.createCharge(payment(m, Payment.Purpose.JOIN, halalas), m);
            server.verify();
        }
    }

    @Test
    void zeroPiiBeyondNameAndEmailGoesToTap() {
        Member m = member("Hozayfah");
        server.expect(requestTo(BASE + "/charges"))
                .andExpect(jsonPath("$.customer.phone").doesNotExist())
                .andExpect(jsonPath("$.customer.national_id").doesNotExist())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("0512345678"))))
                .andRespond(withSuccess(CREATE_OK, MediaType.APPLICATION_JSON));
        client.createCharge(payment(m, Payment.Purpose.JOIN, 12345), m);
        server.verify();
    }

    @Test
    void customerNameFallsBackToArabicWhenNoEnglishName() {
        Member m = member(null);
        server.expect(requestTo(BASE + "/charges"))
                .andExpect(jsonPath("$.customer.first_name").value("حذيفة"))
                .andRespond(withSuccess(CREATE_OK, MediaType.APPLICATION_JSON));
        client.createCharge(payment(m, Payment.Purpose.JOIN, 12345), m);
        server.verify();
    }

    @Test
    void trailingSlashInPublicBaseUrlDoesNotProduceDoubleSlashes() {
        TapClient local = clientFor("https://athar.example/");
        Member m = member("Hozayfah");
        server.expect(requestTo(BASE + "/charges"))
                .andExpect(jsonPath("$.redirect.url").value("https://athar.example/api/public/payments/return"))
                .andExpect(jsonPath("$.post.url").value("https://athar.example/api/public/webhooks/payments"))
                .andRespond(withSuccess(CREATE_OK, MediaType.APPLICATION_JSON));
        local.createCharge(payment(m, Payment.Purpose.JOIN, 12345), m);
        server.verify();
    }

    @Test
    void createChargeReturnsIdStatusAndHostedCheckoutUrl() {
        server.expect(requestTo(BASE + "/charges"))
                .andRespond(withSuccess(CREATE_OK, MediaType.APPLICATION_JSON));
        Member m = member("Hozayfah");

        TapChargeDTO c = client.createCharge(payment(m, Payment.Purpose.JOIN, 12345), m);

        assertThat(c.id()).isEqualTo("chg_TS01A1234567");
        assertThat(c.status()).isEqualTo("INITIATED");
        assertThat(c.transaction().url()).isEqualTo("https://checkout.tap.company/v2/gosecure/abc");
        assertThat(c.amount()).isEqualByComparingTo("123.45");
    }

    @Test
    void createChargeWithoutCheckoutUrlIsAnErrorNotASilentNull() {
        server.expect(requestTo(BASE + "/charges")).andRespond(withSuccess(
                "{\"id\":\"chg_X\",\"status\":\"INITIATED\",\"transaction\":{\"created\":\"1\"}}",
                MediaType.APPLICATION_JSON));
        Member m = member("Hozayfah");
        Payment p = payment(m, Payment.Purpose.JOIN, 12345);
        assertThatThrownBy(() -> client.createCharge(p, m))
                .isInstanceOf(PaymentGatewayException.class);
    }

    @Test
    void createChargeWithBlankIdIsAnError() {
        server.expect(requestTo(BASE + "/charges")).andRespond(withSuccess(
                "{\"id\":\"\",\"status\":\"INITIATED\",\"transaction\":{\"url\":\"https://x\"}}",
                MediaType.APPLICATION_JSON));
        Member m = member("Hozayfah");
        Payment p = payment(m, Payment.Purpose.JOIN, 12345);
        assertThatThrownBy(() -> client.createCharge(p, m))
                .isInstanceOf(PaymentGatewayException.class);
    }

    @Test
    void gatewayErrorsBecomePaymentGatewayExceptionWithoutLeakingBodyOrPii() {
        server.expect(requestTo(BASE + "/charges")).andRespond(
                withStatus(org.springframework.http.HttpStatus.BAD_REQUEST).contentType(MediaType.APPLICATION_JSON)
                        .body("{\"errors\":[{\"code\":\"1101\",\"description\":\"SECRETBODY member5@example.com\"}]}"));
        Member m = member("Hozayfah");
        Payment p = payment(m, Payment.Purpose.JOIN, 12345);

        assertThatThrownBy(() -> client.createCharge(p, m))
                .isInstanceOf(PaymentGatewayException.class)
                .hasMessageContaining("400")
                .satisfies(e -> {
                    assertThat(e.getMessage()).doesNotContain("SECRETBODY").doesNotContain("member5@example.com")
                            .doesNotContain(KEY);
                    assertThat(String.valueOf(e.getCause())).doesNotContain("SECRETBODY");
                });
    }

    @Test
    void serverErrorAlsoBecomesPaymentGatewayException() {
        server.expect(requestTo(BASE + "/charges")).andRespond(withServerError());
        Member m = member("Hozayfah");
        Payment p = payment(m, Payment.Purpose.JOIN, 12345);
        assertThatThrownBy(() -> client.createCharge(p, m))
                .isInstanceOf(PaymentGatewayException.class).hasMessageContaining("500");
    }

    @Test
    void retrieveChargeGetsByIdWithBearerKeyAndParsesTapDocsSample() throws IOException {
        String body = new String(getClass().getResourceAsStream("/tap/retrieve-charge-cancelled-bhd.json")
                .readAllBytes(), StandardCharsets.UTF_8);
        server.expect(requestTo(BASE + "/charges/chg_TS020420211019Ja242609987"))
                .andExpect(method(HttpMethod.GET))
                .andExpect(header("Authorization", "Bearer " + KEY))
                .andRespond(withSuccess(body, MediaType.APPLICATION_JSON));

        TapChargeDTO c = client.retrieveCharge("chg_TS020420211019Ja242609987");

        assertThat(c.id()).isEqualTo("chg_TS020420211019Ja242609987");
        assertThat(c.status()).isEqualTo("CANCELLED");
        assertThat(c.currency()).isEqualTo("BHD");
        assertThat(c.amount()).isEqualByComparingTo("1");
        assertThat(c.reference().gateway()).isEqualTo("00");
        assertThat(c.reference().payment()).isEqualTo("5726211019090490134");
        assertThat(c.transaction().created()).isEqualTo("1632651545003");
        server.verify();
    }

    @Test
    void retrieveChargeErrorsBecomePaymentGatewayException() {
        server.expect(requestTo(BASE + "/charges/chg_1")).andRespond(withStatus(org.springframework.http.HttpStatus.NOT_FOUND));
        assertThatThrownBy(() -> client.retrieveCharge("chg_1")).isInstanceOf(PaymentGatewayException.class)
                .hasMessageContaining("404");
    }

    @Test
    void retrieveRefusesIdsThatCouldSteerTheRequestElsewhere() {
        for (String bad : new String[]{"../customers/cus_1", "chg_1/../../x", "chg_1?x=1", "", " ", "cus_123", "chg_ 1"}) {
            assertThatThrownBy(() -> client.retrieveCharge(bad)).as(bad).isInstanceOf(IllegalArgumentException.class);
        }
        server.verify(); // no HTTP call was made
    }
}
