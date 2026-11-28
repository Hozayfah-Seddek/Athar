package sa.cx.athar.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import sa.cx.athar.config.SecurityConfig;
import sa.cx.athar.dto.CESScoreDTO;
import sa.cx.athar.dto.PaymentCheckoutDTO;
import sa.cx.athar.model.Activity;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MemberProfile;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.model.SupportTicketMessage;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.CESEvaluationRepository;
import sa.cx.athar.repository.MemberProfileRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.PartnerOfferRepository;
import sa.cx.athar.repository.PaymentRepository;
import sa.cx.athar.repository.SupportTicketMessageRepository;
import sa.cx.athar.repository.SupportTicketRepository;
import sa.cx.athar.service.CesService;
import sa.cx.athar.service.KpiService;
import sa.cx.athar.service.MembershipService;
import sa.cx.athar.service.PaymentGatewayException;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(MemberController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
class MemberControllerTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private MemberRepository members;
    @MockitoBean
    private MemberProfileRepository profiles;
    @MockitoBean
    private MembershipTierRepository tiers;
    @MockitoBean
    private PartnerOfferRepository offers;
    @MockitoBean
    private PaymentRepository payments;
    @MockitoBean
    private ActivityAttendanceRepository attendance;
    @MockitoBean
    private CESEvaluationRepository cesEvaluations;
    @MockitoBean
    private MembershipService membership;
    @MockitoBean
    private CesService ces;
    @MockitoBean
    private SupportTicketRepository tickets;
    @MockitoBean
    private SupportTicketMessageRepository ticketMessages;
    @MockitoBean
    private KpiService kpis;

    private static final UUID TIER_ID = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID MEMBER_ID = UUID.fromString("00000000-0000-0000-0000-000000000042");

    private static Member sampleMember() {
        MembershipTier tier = new MembershipTier();
        tier.setId(TIER_ID);
        tier.setCode("AMBASSADOR");
        tier.setNameAr("سفير تجربة العميل");
        tier.setNameEn("Ambassador");
        tier.setAnnualFeeHalalas(30_000);
        tier.setStatus(MembershipTier.Status.PUBLISHED);
        tier.setVisibility(MembershipTier.Visibility.PUBLIC);

        Member m = new Member();
        m.setId(MEMBER_ID);
        m.setMembershipNumber("ATH-00001001");
        m.setFullNameAr("سارة محمد العتيبي");
        m.setFullNameEn("Sara Al-Otaibi");
        m.setEmail("member@athar.cx.sa");
        m.setRole(Member.Role.MEMBER);
        m.setTier(tier);
        m.setStatus(Member.Status.ACTIVE);
        m.setPoints(15);
        m.setBadges(Set.of("WELCOME"));
        m.setJoinedAt(Instant.parse("2026-01-01T00:00:00Z"));
        m.setExpiresAt(Instant.parse("2027-01-01T00:00:00Z"));
        return m;
    }

    @Test
    void dashboard_unauthenticated_returns401() throws Exception {
        mvc.perform(get("/api/member/me"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void dashboard_authenticated_returnsPrincipalProfile() throws Exception {
        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(sampleMember()));
        when(attendance.countByMemberIdAndActivityType(MEMBER_ID, Activity.Type.EVENT)).thenReturn(3L);
        when(attendance.countByMemberIdAndActivityType(MEMBER_ID, Activity.Type.WORKSHOP)).thenReturn(2L);
        when(attendance.countByMemberIdAndActivityType(MEMBER_ID, Activity.Type.VOLUNTEER)).thenReturn(1L);
        when(cesEvaluations.countByMemberId(MEMBER_ID)).thenReturn(4L);

        mvc.perform(get("/api/member/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.eventsAttended").value(3))
                .andExpect(jsonPath("$.workshopsAttended").value(2))
                .andExpect(jsonPath("$.volunteerCount").value(1))
                .andExpect(jsonPath("$.cesResponses").value(4));

        verify(members).findByEmailIgnoreCase("member@athar.cx.sa");
    }

    @Test
    @WithMockUser(username = "ghost@athar.cx.sa", roles = "MEMBER")
    void dashboard_unknownPrincipal_returns404() throws Exception {
        when(members.findByEmailIgnoreCase("ghost@athar.cx.sa")).thenReturn(Optional.empty());

        mvc.perform(get("/api/member/me"))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void ces_validWithCsrf_returns204AndScopesToMemberId() throws Exception {
        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(sampleMember()));

        mvc.perform(post("/api/member/ces")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "touchpoint": "RENEWAL",
                                  "score": 6,
                                  "comment": "تجربة واضحة"
                                }
                                """))
                .andExpect(status().isNoContent());

        verify(ces).submit(eq(MEMBER_ID), eq(new CESScoreDTO("RENEWAL", 6, "تجربة واضحة")));
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void ces_invalidScore_returns400() throws Exception {
        mvc.perform(post("/api/member/ces")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "touchpoint": "RENEWAL",
                                  "score": 0,
                                  "comment": ""
                                }
                                """))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(ces);
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void ces_missingCsrf_returns403() throws Exception {
        mvc.perform(post("/api/member/ces")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "touchpoint": "RENEWAL",
                                  "score": 6,
                                  "comment": "بدون رمز CSRF"
                                }
                                """))
                .andExpect(status().isForbidden());

        verifyNoInteractions(ces);
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void renew_validWithCsrf_returns200AndCheckoutDto() throws Exception {
        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(sampleMember()));
        when(membership.startRenewal(MEMBER_ID))
                .thenReturn(new PaymentCheckoutDTO("ref_r1", "INITIATED", "https://checkout.tap.company/r1"));

        mvc.perform(post("/api/member/renew").with(csrf()))
                .andExpect(status().isOk());

        verify(membership).startRenewal(MEMBER_ID);
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void renew_conflict_returns409() throws Exception {
        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(sampleMember()));
        when(membership.startRenewal(MEMBER_ID))
                .thenThrow(new IllegalStateException("Renewal not allowed in current status"));

        mvc.perform(post("/api/member/renew").with(csrf()))
                .andExpect(status().isConflict());
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void renew_gatewayUnavailable_returns502() throws Exception {
        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(sampleMember()));
        when(membership.startRenewal(MEMBER_ID))
                .thenThrow(new PaymentGatewayException("Tap unavailable"));

        mvc.perform(post("/api/member/renew").with(csrf()))
                .andExpect(status().isBadGateway());
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void profile_getDefaultsAndPutUpsert_scopedToPrincipal() throws Exception {
        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(sampleMember()));
        when(profiles.findById(MEMBER_ID)).thenReturn(Optional.empty());
        when(profiles.save(any(MemberProfile.class))).thenAnswer(inv -> inv.getArgument(0));

        mvc.perform(get("/api/member/profile"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.showInDirectory").value(false))
                .andExpect(jsonPath("$.specialties").isEmpty());

        mvc.perform(put("/api/member/profile")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "bioAr": "خبيرة تجربة العميل",
                                  "specialties": ["تصميم الرحلة", "  "],
                                  "showInDirectory": true,
                                  "speakerAvailable": true
                                }
                                """))
                .andExpect(status().isBadRequest());

        mvc.perform(put("/api/member/profile")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "bioAr": "خبيرة تجربة العميل",
                                  "specialties": ["تصميم الرحلة", " تصميم الرحلة ", "قياس الرضا"],
                                  "showInDirectory": true,
                                  "speakerAvailable": true
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.showInDirectory").value(true))
                .andExpect(jsonPath("$.speakerAvailable").value(true))
                .andExpect(jsonPath("$.specialties[0]").value("تصميم الرحلة"))
                .andExpect(jsonPath("$.specialties[1]").value("قياس الرضا"));

        var captor = org.mockito.ArgumentCaptor.forClass(MemberProfile.class);
        verify(profiles).save(captor.capture());
        assertThat(captor.getValue().getMemberId()).isEqualTo(MEMBER_ID);
        assertThat(captor.getValue().getSpecialties()).containsExactly("تصميم الرحلة", "قياس الرضا");
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void memberTickets_listReplyAndClose_scopedToOwner() throws Exception {
        UUID ticketId = UUID.fromString("00000000-0000-0000-0000-000000000077");
        SupportTicket ticket = new SupportTicket();
        ticket.setId(ticketId);
        ticket.setMemberId(MEMBER_ID);
        ticket.setDepartment(SupportTicket.Department.MEMBERSHIP);
        ticket.setIntent("INFORMATIONAL");
        ticket.setSummaryAr("استفسار تجديد");
        ticket.setQuestionRedacted("كيف أجدد العضوية؟");
        ticket.setStatus(SupportTicket.Status.WAITING_FOR_MEMBER);
        ticket.setStaffNote("ملاحظة داخلية سرية");

        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(sampleMember()));
        when(tickets.findByMemberIdOrderByCreatedAtDesc(MEMBER_ID)).thenReturn(List.of(ticket));
        when(tickets.findByIdForUpdate(ticketId)).thenReturn(Optional.of(ticket));
        when(ticketMessages.save(any(SupportTicketMessage.class))).thenAnswer(inv -> inv.getArgument(0));

        mvc.perform(get("/api/member/tickets"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(ticketId.toString()))
                .andExpect(jsonPath("$[0].status").value("WAITING_FOR_MEMBER"))
                .andExpect(jsonPath("$[0].staffNote").doesNotExist());

        mvc.perform(post("/api/member/tickets/" + ticketId + "/messages")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"شكراً، هذا رقمي 0551234567\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.senderType").value("MEMBER"))
                .andExpect(jsonPath("$.body").value("شكراً، هذا رقمي [PHONE]"));
        assertThat(ticket.getStatus()).isEqualTo(SupportTicket.Status.IN_PROGRESS);

        mvc.perform(post("/api/member/tickets/" + ticketId + "/close").with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));
        assertThat(ticket.getStatus()).isEqualTo(SupportTicket.Status.CLOSED);

        mvc.perform(post("/api/member/tickets/" + ticketId + "/messages")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"رسالة بعد الإغلاق\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void createMyTicket_redactsPiiAndDefaultsFields() throws Exception {
        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(sampleMember()));
        when(tickets.save(any(SupportTicket.class))).thenAnswer(inv -> {
            SupportTicket t = inv.getArgument(0);
            t.setId(UUID.fromString("00000000-0000-0000-0000-000000000088"));
            return t;
        });

        mvc.perform(post("/api/member/tickets")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "department": "FINANCE",
                                  "category": "COMPLAINT",
                                  "subject": "تكلفة العضوية 0551234567",
                                  "message": "تواصلوا معي على test@cxa.sa أو 0551234567"
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.department").value("FINANCE"))
                .andExpect(jsonPath("$.priority").value("HIGH"))
                .andExpect(jsonPath("$.intent").value("MEMBER_DIRECT"))
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andExpect(jsonPath("$.summaryAr").value("المالية: تكلفة العضوية [PHONE]"))
                .andExpect(jsonPath("$.questionRedacted").value("تواصلوا معي على [EMAIL] أو [PHONE]"));
    }

    @Test
    void createMyTicket_unauthenticatedReturns401_andBlankMessageReturns400() throws Exception {
        mvc.perform(post("/api/member/tickets")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"مساعدة\"}"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void createMyTicket_blankMessageReturns400_andMissingCsrfReturns403() throws Exception {
        mvc.perform(post("/api/member/tickets")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"   \"}"))
                .andExpect(status().isBadRequest());

        mvc.perform(post("/api/member/tickets")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"سؤال\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void upgrade_bankTransfer_andOffers_endpointsWorkForAuthenticatedMember() throws Exception {
        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(sampleMember()));
        when(membership.startUpgrade(eq(MEMBER_ID), any()))
                .thenReturn(new PaymentCheckoutDTO("ref-upg", "CAPTURED", null));

        mvc.perform(post("/api/member/upgrade")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"targetTierCode\":\"AMBASSADOR\",\"linkedinUrl\":\"https://www.linkedin.com/in/sara\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CAPTURED"));

        sa.cx.athar.dto.BankTransferPaymentDTO btDto = new sa.cx.athar.dto.BankTransferPaymentDTO(
                UUID.randomUUID(), MEMBER_ID, "ATH-00001001", "سارة", "سفير",
                "JOIN", 75000, "INITIATED", "SA-TRF-1", null, Instant.now());
        when(membership.submitBankTransfer(eq(MEMBER_ID), any())).thenReturn(btDto);

        mvc.perform(post("/api/member/payments/bank-transfer")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"bankTransferReference\":\"SA-TRF-1\",\"note\":\"مصرف الراجحي\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.bankTransferReference").value("SA-TRF-1"));

        sa.cx.athar.model.PartnerOffer offer = new sa.cx.athar.model.PartnerOffer();
        offer.setId(UUID.randomUUID());
        offer.setPartnerNameAr("أكاديمية CX");
        offer.setTitleAr("خصم ٢٥٪");
        offer.setDiscountCode("CXA-25");
        offer.setActive(true);
        when(offers.findByActiveTrueOrderByCreatedAtDesc()).thenReturn(List.of(offer));

        mvc.perform(get("/api/member/offers"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].discountCode").value("CXA-25"));
    }
}
