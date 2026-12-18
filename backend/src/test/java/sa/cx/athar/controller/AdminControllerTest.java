package sa.cx.athar.controller;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import sa.cx.athar.config.SecurityConfig;
import sa.cx.athar.dto.KpiSnapshotDTO;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.model.SupportTicket;
import sa.cx.athar.model.SupportTicketMessage;
import sa.cx.athar.repository.CxDomainRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.repository.MembershipTierRepository;
import sa.cx.athar.repository.PaymentRepository;
import sa.cx.athar.repository.SupportTicketMessageRepository;
import sa.cx.athar.repository.SupportTicketRepository;
import sa.cx.athar.service.KpiService;
import sa.cx.athar.service.MemberServiceMarketplaceService;
import sa.cx.athar.service.MembershipService;
import sa.cx.athar.service.NewsService;
import sa.cx.athar.service.PaymentService;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(AdminController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
class AdminControllerTest {

    private static final UUID TIER_ID = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private static final UUID MISSING_TIER_ID = UUID.fromString("00000000-0000-0000-0000-000000000999");
    private static final UUID MEMBER_ID = UUID.fromString("00000000-0000-0000-0000-000000000007");
    private static final UUID TICKET_ID = UUID.fromString("00000000-0000-0000-0000-000000000005");

    private static final String VALID_TIER_UPDATE_JSON = """
            {
              "nameAr": "سفير محدث",
              "nameEn": "Ambassador Updated",
              "annualFeeHalalas": 45000,
              "benefitsAr": "دخول لكافة الفعاليات",
              "status": "PUBLISHED",
              "visibility": "PUBLIC",
              "audience": "INDIVIDUAL"
            }
            """;

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private KpiService kpis;
    @MockitoBean
    private MemberRepository members;
    @MockitoBean
    private MembershipTierRepository tiers;
    @MockitoBean
    private SupportTicketRepository tickets;
    @MockitoBean
    private SupportTicketMessageRepository ticketMessages;
    @MockitoBean
    private CxDomainRepository domains;
    @MockitoBean
    private PaymentRepository payments;
    @MockitoBean
    private MembershipService membership;
    @MockitoBean
    private PaymentService paymentService;
    @MockitoBean
    private NewsService newsService;
    @MockitoBean
    private MemberServiceMarketplaceService marketplace;

    private static MembershipTier sampleTier() {
        MembershipTier tier = new MembershipTier();
        tier.setId(TIER_ID);
        tier.setCode("AMBASSADOR");
        tier.setNameAr("سفير");
        tier.setNameEn("Ambassador");
        tier.setAnnualFeeHalalas(30_000);
        tier.setBenefitsAr("مزايا");
        tier.setStatus(MembershipTier.Status.PUBLISHED);
        tier.setVisibility(MembershipTier.Visibility.PUBLIC);
        return tier;
    }

    @Test
    void adminEndpoints_unauthenticated_return401() throws Exception {
        mvc.perform(get("/api/admin/kpis"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void adminEndpoints_memberRole_return403() throws Exception {
        mvc.perform(get("/api/admin/tiers"))
                .andExpect(status().isForbidden());

        mvc.perform(put("/api/admin/tiers/" + TIER_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_TIER_UPDATE_JSON))
                .andExpect(status().isForbidden());
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void kpis_staffRole_returnsSnapshot() throws Exception {
        when(kpis.current()).thenReturn(new KpiSnapshotDTO(
                12L, 3L, 1L, 6.4, 25L, 2L, Instant.parse("2026-06-01T12:00:00Z")));

        mvc.perform(get("/api/admin/kpis"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activeMembers").value(12))
                .andExpect(jsonPath("$.pendingApplications").value(3))
                .andExpect(jsonPath("$.expiredMembers").value(1))
                .andExpect(jsonPath("$.ces30dAverage").value(6.4))
                .andExpect(jsonPath("$.ces30dResponses").value(25))
                .andExpect(jsonPath("$.openTickets").value(2));
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void applications_staffRole_returnsPagedModel() throws Exception {
        Member m = new Member();
        m.setId(MEMBER_ID);
        m.setMembershipNumber("ATH-00001001");
        m.setFullNameAr("سارة العتيبي");
        m.setEmail("sara@athar.cx.sa");
        m.setRole(Member.Role.MEMBER);
        m.setStatus(Member.Status.ACTIVE);
        m.setTier(sampleTier());

        when(members.search(eq(Member.Role.MEMBER), anyCollection(), eq("%"), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(m), PageRequest.of(0, 20), 1));

        mvc.perform(get("/api/admin/applications"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].membershipNumber").value("ATH-00001001"))
                .andExpect(jsonPath("$.content[0].tierCode").value("AMBASSADOR"))
                .andExpect(jsonPath("$.page.totalElements").value(1))
                .andExpect(jsonPath("$.page.size").value(20));
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void applications_invalidPagingBounds_returns400() throws Exception {
        mvc.perform(get("/api/admin/applications").param("page", "-1"))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/admin/applications").param("size", "0"))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/admin/applications").param("size", "101"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(members);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void tiers_staffRole_returnsSortedList() throws Exception {
        when(tiers.findAll(Sort.by("annualFeeHalalas"))).thenReturn(List.of(sampleTier()));

        mvc.perform(get("/api/admin/tiers"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].code").value("AMBASSADOR"))
                .andExpect(jsonPath("$[0].annualFeeHalalas").value(30_000));
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void tierById_found_returns200() throws Exception {
        when(tiers.findById(TIER_ID)).thenReturn(Optional.of(sampleTier()));

        mvc.perform(get("/api/admin/tiers/" + TIER_ID))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(TIER_ID.toString()))
                .andExpect(jsonPath("$.code").value("AMBASSADOR"));
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void tierById_missing_returns404() throws Exception {
        when(tiers.findById(MISSING_TIER_ID)).thenReturn(Optional.empty());

        mvc.perform(get("/api/admin/tiers/" + MISSING_TIER_ID))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void updateTier_validWithCsrf_mutatesAndReturns200() throws Exception {
        when(tiers.findById(TIER_ID)).thenReturn(Optional.of(sampleTier()));

        mvc.perform(put("/api/admin/tiers/" + TIER_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_TIER_UPDATE_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nameAr").value("سفير محدث"))
                .andExpect(jsonPath("$.nameEn").value("Ambassador Updated"))
                .andExpect(jsonPath("$.annualFeeHalalas").value(45_000))
                .andExpect(jsonPath("$.benefitsAr").value("دخول لكافة الفعاليات"))
                .andExpect(jsonPath("$.status").value("PUBLISHED"))
                .andExpect(jsonPath("$.visibility").value("PUBLIC"))
                .andExpect(jsonPath("$.audience").value("INDIVIDUAL"));
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void updateTier_blankNameAr_returns400() throws Exception {
        mvc.perform(put("/api/admin/tiers/" + TIER_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_TIER_UPDATE_JSON.replace("\"nameAr\": \"سفير محدث\"", "\"nameAr\": \" \"")))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(tiers);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void updateTier_negativeAnnualFee_returns400() throws Exception {
        mvc.perform(put("/api/admin/tiers/" + TIER_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_TIER_UPDATE_JSON.replace("\"annualFeeHalalas\": 45000", "\"annualFeeHalalas\": -100")))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(tiers);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void updateTier_missingId_returns404() throws Exception {
        when(tiers.findById(MISSING_TIER_ID)).thenReturn(Optional.empty());

        mvc.perform(put("/api/admin/tiers/" + MISSING_TIER_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_TIER_UPDATE_JSON))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void updateTier_missingCsrf_returns403() throws Exception {
        mvc.perform(put("/api/admin/tiers/" + TIER_ID)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_TIER_UPDATE_JSON))
                .andExpect(status().isForbidden());

        verifyNoInteractions(tiers);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void openTickets_staffRole_returnsOpenRedactedTickets() throws Exception {
        SupportTicket ticket = new SupportTicket();
        ticket.setId(TICKET_ID);
        ticket.setDepartment(SupportTicket.Department.FINANCE);
        ticket.setIntent("PAYMENT");
        ticket.setQuestionRedacted("سؤال [REDACTED_PHONE]");
        ticket.setStatus(SupportTicket.Status.OPEN);

        when(tickets.findByStatusInAndDepartmentInAndPriorityInOrderByCreatedAtDesc(
                eq(java.util.EnumSet.of(SupportTicket.Status.OPEN)), anyCollection(), anyCollection()))
                .thenReturn(List.of(ticket));

        mvc.perform(get("/api/admin/tickets").param("status", "OPEN"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(TICKET_ID.toString()))
                .andExpect(jsonPath("$[0].department").value("FINANCE"))
                .andExpect(jsonPath("$[0].intent").value("PAYMENT"))
                .andExpect(jsonPath("$[0].questionRedacted").value("سؤال [REDACTED_PHONE]"))
                .andExpect(jsonPath("$[0].status").value("OPEN"));
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void updateTicket_staffNoteWithPhone_isStoredMasked() throws Exception {
        SupportTicket ticket = new SupportTicket();
        ticket.setId(TICKET_ID);
        ticket.setDepartment(SupportTicket.Department.FINANCE);
        ticket.setIntent("PAYMENT");
        ticket.setStatus(SupportTicket.Status.OPEN);
        when(tickets.findByIdForUpdate(TICKET_ID)).thenReturn(Optional.of(ticket));

        mvc.perform(patch("/api/admin/tickets/" + TICKET_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"IN_PROGRESS\",\"priority\":\"HIGH\",\"staffNote\":\"اتصل على 0551234567\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.priority").value("HIGH"))
                .andExpect(jsonPath("$.staffNote").value("اتصل على [PHONE]"));

        assertThat(ticket.getStaffNote()).isEqualTo("اتصل على [PHONE]");
        assertThat(ticket.getPriority()).isEqualTo(SupportTicket.Priority.HIGH);
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void updateTicket_memberRole_returns403() throws Exception {
        mvc.perform(patch("/api/admin/tickets/" + TICKET_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"status\":\"CLOSED\"}"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(tickets);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void approve_andReject_return200_andConflictOnInvalidState() throws Exception {
        Member m = new Member();
        m.setId(MEMBER_ID);
        m.setMembershipNumber("ATH-00001001");
        m.setFullNameAr("سارة العتيبي");
        m.setEmail("sara@athar.cx.sa");
        m.setRole(Member.Role.MEMBER);
        m.setStatus(Member.Status.PENDING_PAYMENT);
        m.setTier(sampleTier());

        when(membership.approve(MEMBER_ID)).thenReturn(m);
        mvc.perform(post("/api/admin/applications/" + MEMBER_ID + "/approve").with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING_PAYMENT"));

        when(membership.reject(MEMBER_ID)).thenThrow(new IllegalStateException("Cannot reject member in status PENDING_PAYMENT"));
        mvc.perform(post("/api/admin/applications/" + MEMBER_ID + "/reject").with(csrf()))
                .andExpect(status().isConflict());
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void suspend_recordsRedactedReason_andReinstateClearsWhenOmitted() throws Exception {
        Member m = new Member();
        m.setId(MEMBER_ID);
        m.setMembershipNumber("ATH-00001007");
        m.setFullNameAr("عبدالله القحطاني");
        m.setEmail("abdullah@athar.cx.sa");
        m.setRole(Member.Role.MEMBER);
        m.setStatus(Member.Status.ACTIVE);
        m.setJoinedAt(Instant.now().minusSeconds(3600));
        m.setExpiresAt(Instant.now().plusSeconds(86400));
        m.setTier(sampleTier());

        when(members.findByIdForUpdate(MEMBER_ID)).thenReturn(Optional.of(m));
        mvc.perform(post("/api/admin/applications/" + MEMBER_ID + "/suspend").with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"  مخالفة اللائحة — تواصل عبر test@example.com  \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUSPENDED"))
                .andExpect(jsonPath("$.statusReason").value("مخالفة اللائحة — تواصل عبر [EMAIL]"));

        mvc.perform(post("/api/admin/applications/" + MEMBER_ID + "/reinstate").with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ACTIVE"))
                .andExpect(jsonPath("$.statusReason").isEmpty());
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void staff_returnsStaffNamesWithoutPii_andTicketAssigneeValidatesStaffRole() throws Exception {
        UUID staffId = UUID.fromString("00000000-0000-0000-0000-000000000099");
        Member staff = new Member();
        staff.setId(staffId);
        staff.setFullNameAr("مشرف عمليات أثر");
        staff.setEmail("staff@athar.cx.sa");
        staff.setRole(Member.Role.STAFF);

        Member nonStaff = new Member();
        nonStaff.setId(MEMBER_ID);
        nonStaff.setRole(Member.Role.MEMBER);

        when(members.findByRoleOrderByFullNameAr(Member.Role.STAFF)).thenReturn(List.of(staff));
        mvc.perform(get("/api/admin/staff"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(staffId.toString()))
                .andExpect(jsonPath("$[0].fullNameAr").value("مشرف عمليات أثر"))
                .andExpect(jsonPath("$[0].email").doesNotExist());

        SupportTicket ticket = new SupportTicket();
        ticket.setId(TICKET_ID);
        ticket.setDepartment(SupportTicket.Department.MEMBERSHIP);
        ticket.setStatus(SupportTicket.Status.OPEN);
        when(tickets.findByIdForUpdate(TICKET_ID)).thenReturn(Optional.of(ticket));
        when(members.findById(staffId)).thenReturn(Optional.of(staff));
        when(members.findById(MEMBER_ID)).thenReturn(Optional.of(nonStaff));

        mvc.perform(patch("/api/admin/tickets/" + TICKET_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assignedTo\":\"" + staffId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedTo").value(staffId.toString()));

        mvc.perform(patch("/api/admin/tickets/" + TICKET_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"staffNote\":\"ملاحظة فقط\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedTo").value(staffId.toString()));

        mvc.perform(patch("/api/admin/tickets/" + TICKET_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assignedTo\":null,\"status\":\"IN_PROGRESS\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedTo").value(staffId.toString()))
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"));

        mvc.perform(patch("/api/admin/tickets/" + TICKET_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assignedTo\":\"\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.assignedTo").isEmpty());

        mvc.perform(patch("/api/admin/tickets/" + TICKET_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assignedTo\":\"not-a-uuid\"}"))
                .andExpect(status().isBadRequest());

        mvc.perform(patch("/api/admin/tickets/" + TICKET_ID)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"assignedTo\":\"" + MEMBER_ID + "\"}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void replyToTicket_redactsPiiAndTransitionsToWaitingForMember() throws Exception {
        SupportTicket ticket = new SupportTicket();
        ticket.setId(TICKET_ID);
        ticket.setMemberId(MEMBER_ID);
        ticket.setDepartment(SupportTicket.Department.MEMBERSHIP);
        ticket.setStatus(SupportTicket.Status.OPEN);
        when(tickets.findByIdForUpdate(TICKET_ID)).thenReturn(Optional.of(ticket));
        when(ticketMessages.save(any(SupportTicketMessage.class))).thenAnswer(inv -> {
            SupportTicketMessage m = inv.getArgument(0);
            m.setId(UUID.fromString("00000000-0000-0000-0000-000000000088"));
            return m;
        });

        mvc.perform(post("/api/admin/tickets/" + TICKET_ID + "/messages")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"تواصل معنا عبر 0551234567 أو test@example.sa\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.senderType").value("STAFF"))
                .andExpect(jsonPath("$.body").value("تواصل معنا عبر [PHONE] أو [EMAIL]"));

        assertThat(ticket.getStatus()).isEqualTo(SupportTicket.Status.WAITING_FOR_MEMBER);

        SupportTicket anonTicket = new SupportTicket();
        anonTicket.setId(TICKET_ID);
        anonTicket.setDepartment(SupportTicket.Department.MEMBERSHIP);
        anonTicket.setStatus(SupportTicket.Status.OPEN);
        when(tickets.findByIdForUpdate(TICKET_ID)).thenReturn(Optional.of(anonTicket));

        mvc.perform(post("/api/admin/tickets/" + TICKET_ID + "/messages")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"body\":\"تمت المتابعة عبر البريد\"}"))
                .andExpect(status().isCreated());

        assertThat(anonTicket.getStatus()).isEqualTo(SupportTicket.Status.IN_PROGRESS);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void domains_andBankTransfers_crudAndConfirmWork() throws Exception {
        sa.cx.athar.model.CxDomain d = new sa.cx.athar.model.CxDomain();
        d.setId(UUID.randomUUID());
        d.setNameAr("تصميم الخدمات");
        d.setCategory("تجربة العميل");
        d.setActive(true);
        when(domains.existsByNameArIgnoreCase("تصميم الخدمات")).thenReturn(false);
        when(domains.save(any())).thenReturn(d);

        mvc.perform(post("/api/admin/domains")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"nameAr\":\"تصميم الخدمات\",\"category\":\"تجربة العميل\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.nameAr").value("تصميم الخدمات"));

        UUID paymentId = UUID.randomUUID();
        sa.cx.athar.dto.BankTransferPaymentDTO confirmed = new sa.cx.athar.dto.BankTransferPaymentDTO(
                paymentId, MEMBER_ID, "ATH-00001011", "سعود", "المنشآت الماسية",
                "JOIN", 10000000, "CAPTURED", "SA-TRF-2026-8841", null, Instant.now());
        when(paymentService.confirmBankTransfer(paymentId)).thenReturn(confirmed);

        mvc.perform(post("/api/admin/payments/" + paymentId + "/confirm").with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CAPTURED"));
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void news_adminCrudEndpointsWork() throws Exception {
        UUID articleId = UUID.randomUUID();
        sa.cx.athar.dto.NewsArticleDTO dto = new sa.cx.athar.dto.NewsArticleDTO(
                articleId, "cxa-news-1", "إعلان الملتقى", "ملخص", "تفاصيل الخبر",
                "فعاليات", true, Instant.now(), "مشرف عمليات أثر", Instant.now());
        when(newsService.listAllAdmin()).thenReturn(List.of(dto));
        when(newsService.create(any(), eq("staff@athar.cx.sa"))).thenReturn(dto);
        when(newsService.update(eq(articleId), any())).thenReturn(dto);

        mvc.perform(get("/api/admin/news"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].slug").value("cxa-news-1"));

        mvc.perform(post("/api/admin/news")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"slug\":\"cxa-news-1\",\"titleAr\":\"إعلان الملتقى\",\"bodyMd\":\"تفاصيل الخبر\",\"published\":true}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.titleAr").value("إعلان الملتقى"));

        mvc.perform(put("/api/admin/news/" + articleId)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"slug\":\"cxa-news-1\",\"titleAr\":\"إعلان الملتقى\",\"bodyMd\":\"تفاصيل الخبر\",\"published\":true}"))
                .andExpect(status().isOk());

        mvc.perform(delete("/api/admin/news/" + articleId).with(csrf()))
                .andExpect(status().isNoContent());
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void news_adminEndpointsForbidMembers() throws Exception {
        mvc.perform(get("/api/admin/news")).andExpect(status().isForbidden());
    }
}
