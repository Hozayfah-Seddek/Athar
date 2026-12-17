package sa.cx.athar.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import sa.cx.athar.config.SecurityConfig;
import sa.cx.athar.model.Payment;
import sa.cx.athar.repository.CxDomainRepository;
import sa.cx.athar.repository.MemberProfileRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MemberServiceOfferingRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.OrganizationRepository;
import sa.cx.athar.service.CesService;
import sa.cx.athar.service.MembershipService;
import sa.cx.athar.service.MentorshipService;
import sa.cx.athar.service.NewsService;
import sa.cx.athar.service.PaymentGatewayException;
import sa.cx.athar.service.PaymentService;
import sa.cx.athar.service.PaymentWebhookService;

import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(PublicController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
class PublicControllerWebhookTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private MembershipTierRepository tiers;
    @MockitoBean
    private MemberProfileRepository profiles;
    @MockitoBean
    private OrganizationRepository organizations;
    @MockitoBean
    private CxDomainRepository domains;
    @MockitoBean
    private MembershipService membership;
    @MockitoBean
    private CesService ces;
    @MockitoBean
    private PaymentWebhookService webhooks;
    @MockitoBean
    private MemberRepository members;
    @MockitoBean
    private MemberServiceOfferingRepository services;
    @MockitoBean
    private MentorshipService mentorshipService;
    @MockitoBean
    private NewsService newsService;

    @Test
    void webhook_succeedsWithoutCsrf_andForwardsRawBodyAndHashstring() throws Exception {
        String body = "{\"id\":\"chg_TS01A1234567\",\"status\":\"CAPTURED\"}";

        mvc.perform(post("/api/public/webhooks/payments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("hashstring", "deadbeef")
                        .content(body))
                .andExpect(status().isNoContent());

        verify(webhooks).handleWebhook(body, "deadbeef");
    }

    @Test
    void webhook_returns401WhenSignatureIsInvalid() throws Exception {
        doThrow(new SecurityException("Invalid Tap webhook hashstring"))
                .when(webhooks).handleWebhook("{}", "bad");

        mvc.perform(post("/api/public/webhooks/payments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .header("hashstring", "bad")
                        .content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void webhook_returns400OnMalformedBody() throws Exception {
        doThrow(new IllegalArgumentException("Malformed webhook JSON"))
                .when(webhooks).handleWebhook("not-json", null);

        mvc.perform(post("/api/public/webhooks/payments")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("not-json"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void return_joinCaptured_redirectsToLoginWithCapturedFlag() throws Exception {
        when(webhooks.handleReturn("chg_TS01A1234567"))
                .thenReturn(new PaymentService.Outcome(Payment.Purpose.JOIN, Payment.Status.CAPTURED));

        mvc.perform(get("/api/public/payments/return").param("tap_id", "chg_TS01A1234567"))
                .andExpect(status().isFound())
                .andExpect(header().string("Location", "/login?payment=captured"));
    }

    @Test
    void return_renewFailed_redirectsToMemberWithFailedFlag() throws Exception {
        when(webhooks.handleReturn("chg_TS01A1234567"))
                .thenReturn(new PaymentService.Outcome(Payment.Purpose.RENEW, Payment.Status.FAILED));

        mvc.perform(get("/api/public/payments/return").param("tap_id", "chg_TS01A1234567"))
                .andExpect(status().isFound())
                .andExpect(header().string("Location", "/member?payment=failed"));
    }

    @Test
    void return_gatewayUnavailable_returns502BadGateway() throws Exception {
        when(webhooks.handleReturn("chg_TS01A1234567"))
                .thenThrow(new PaymentGatewayException("Tap retrieve charge failed with status 500"));

        mvc.perform(get("/api/public/payments/return").param("tap_id", "chg_TS01A1234567"))
                .andExpect(status().isBadGateway());
    }
}
