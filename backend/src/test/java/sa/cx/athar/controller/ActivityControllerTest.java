package sa.cx.athar.controller;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import sa.cx.athar.config.SecurityConfig;
import sa.cx.athar.dto.ActivityDTO;
import sa.cx.athar.model.Activity;
import sa.cx.athar.model.Member;
import sa.cx.athar.model.MembershipTier;
import sa.cx.athar.repository.ActivityAttendanceRepository;
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.service.ActivityService;
import sa.cx.athar.service.CheckInCodeService;
import sa.cx.athar.service.KpiService;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ActivityController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
class ActivityControllerTest {

    private static final UUID ACTIVITY_ID = UUID.fromString("00000000-0000-0000-0000-000000000005");
    private static final UUID MISSING_ACTIVITY_ID = UUID.fromString("00000000-0000-0000-0000-000000000999");
    private static final UUID MEMBER_ID = UUID.fromString("00000000-0000-0000-0000-000000000011");

    private static final String VALID_ACTIVITY_JSON = """
            {
              "titleAr": "ورشة تجربة العميل",
              "type": "WORKSHOP",
              "startsAt": "2028-07-01T16:00:00Z",
              "points": 20
            }
            """;
    private static final String NUMBER_JSON = "{\"membershipNumber\":\"ATH-00001001\"}";

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private ActivityRepository activities;
    @MockitoBean
    private ActivityService service;
    @MockitoBean
    private MemberRepository members;
    @MockitoBean
    private ActivityAttendanceRepository attendance;
    @MockitoBean
    private KpiService kpis;
    @MockitoBean
    private CheckInCodeService codes;

    private static Activity sampleActivity() {
        Activity a = new Activity();
        a.setId(ACTIVITY_ID);
        a.setTitleAr("ورشة تجربة العميل");
        a.setType(Activity.Type.WORKSHOP);
        a.setStartsAt(Instant.parse("2026-07-01T16:00:00Z"));
        a.setPoints(20);
        return a;
    }

    private static Member sampleMember() {
        MembershipTier tier = new MembershipTier();
        tier.setNameAr("أساسية");
        Member m = new Member();
        m.setId(MEMBER_ID);
        m.setMembershipNumber("ATH-00001001");
        m.setFullNameAr("سارة");
        m.setEmail("member@athar.cx.sa");
        m.setRole(Member.Role.MEMBER);
        m.setTier(tier);
        m.setPoints(100);
        return m;
    }

    @Test
    void list_unauthenticated_returns401() throws Exception {
        mvc.perform(get("/api/activities"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void list_memberRole_returns200AndActivities() throws Exception {
        when(activities.findAllByOrderByStartsAtDesc()).thenReturn(List.of(sampleActivity()));

        mvc.perform(get("/api/activities"))
                .andExpect(status().isOk());

        verify(activities).findAllByOrderByStartsAtDesc();
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void create_memberRole_returns403() throws Exception {
        mvc.perform(post("/api/admin/activities")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_ACTIVITY_JSON))
                .andExpect(status().isForbidden());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void create_staffRoleWithCsrf_returns201() throws Exception {
        when(service.create(any(ActivityDTO.class))).thenReturn(sampleActivity());

        mvc.perform(post("/api/admin/activities")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_ACTIVITY_JSON))
                .andExpect(status().isCreated());

        ArgumentCaptor<ActivityDTO> captor = ArgumentCaptor.forClass(ActivityDTO.class);
        verify(service).create(captor.capture());
        ActivityDTO dto = captor.getValue();
        assertThat(dto.titleAr()).isEqualTo("ورشة تجربة العميل");
        assertThat(dto.type()).isEqualTo(Activity.Type.WORKSHOP);
        assertThat(dto.startsAt()).isEqualTo(Instant.parse("2028-07-01T16:00:00Z"));
        assertThat(dto.points()).isEqualTo(20);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void create_invalidBody_returns400() throws Exception {
        mvc.perform(post("/api/admin/activities")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "titleAr": " ",
                                  "type": "WORKSHOP",
                                  "startsAt": "2028-07-01T16:00:00Z",
                                  "points": -1
                                }
                                """))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void create_pastStartsAt_returns400() throws Exception {
        mvc.perform(post("/api/admin/activities")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "titleAr": "فعالية قديمة",
                                  "type": "EVENT",
                                  "startsAt": "2020-01-01T10:00:00Z",
                                  "points": 10
                                }
                                """))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void create_missingCsrf_returns403() throws Exception {
        mvc.perform(post("/api/admin/activities")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(VALID_ACTIVITY_JSON))
                .andExpect(status().isForbidden());

        verifyNoInteractions(service);
    }

    // ---- staff fallback: check in by membership number --------------------------------

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void checkIn_memberRole_returns403() throws Exception {
        mvc.perform(post("/api/admin/activities/" + ACTIVITY_ID + "/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(NUMBER_JSON))
                .andExpect(status().isForbidden());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkIn_staffRoleWithCsrf_returns200WithResult() throws Exception {
        when(activities.findById(ACTIVITY_ID)).thenReturn(Optional.of(sampleActivity()));
        when(members.findByMembershipNumber("ATH-00001001")).thenReturn(Optional.of(sampleMember()));
        when(attendance.existsByActivityIdAndMemberId(ACTIVITY_ID, MEMBER_ID)).thenReturn(false);
        when(attendance.countByActivityId(ACTIVITY_ID)).thenReturn(1L);

        mvc.perform(post("/api/admin/activities/" + ACTIVITY_ID + "/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(NUMBER_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alreadyCheckedIn").value(false))
                .andExpect(jsonPath("$.pointsAwarded").value(20))
                .andExpect(jsonPath("$.totalPoints").value(120));

        verify(service).recordAttendance(ACTIVITY_ID, "ATH-00001001");
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkIn_alreadyRecorded_returns200RepeatWithoutPoints() throws Exception {
        when(activities.findById(ACTIVITY_ID)).thenReturn(Optional.of(sampleActivity()));
        when(members.findByMembershipNumber("ATH-00001001")).thenReturn(Optional.of(sampleMember()));
        when(attendance.existsByActivityIdAndMemberId(ACTIVITY_ID, MEMBER_ID)).thenReturn(true);

        mvc.perform(post("/api/admin/activities/" + ACTIVITY_ID + "/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(NUMBER_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.alreadyCheckedIn").value(true))
                .andExpect(jsonPath("$.pointsAwarded").value(0));
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkIn_inactiveMember_returns400() throws Exception {
        when(activities.findById(ACTIVITY_ID)).thenReturn(Optional.of(sampleActivity()));
        when(members.findByMembershipNumber("ATH-00001001")).thenReturn(Optional.of(sampleMember()));
        doThrow(new IllegalArgumentException("No active member ATH-00001001"))
                .when(service).recordAttendance(ACTIVITY_ID, "ATH-00001001");

        mvc.perform(post("/api/admin/activities/" + ACTIVITY_ID + "/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(NUMBER_JSON))
                .andExpect(status().isBadRequest());
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkIn_blankMembershipNumber_returns400() throws Exception {
        mvc.perform(post("/api/admin/activities/" + ACTIVITY_ID + "/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"membershipNumber\":\"  \"}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkIn_unknownActivity_returns404() throws Exception {
        when(activities.findById(MISSING_ACTIVITY_ID)).thenReturn(Optional.empty());

        mvc.perform(post("/api/admin/activities/" + MISSING_ACTIVITY_ID + "/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(NUMBER_JSON))
                .andExpect(status().isNotFound());

        verify(service, never()).recordAttendance(any(UUID.class), anyString());
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkIn_unknownMember_returns400() throws Exception {
        when(activities.findById(ACTIVITY_ID)).thenReturn(Optional.of(sampleActivity()));
        when(members.findByMembershipNumber("ATH-00001001")).thenReturn(Optional.empty());

        mvc.perform(post("/api/admin/activities/" + ACTIVITY_ID + "/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(NUMBER_JSON))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(service);
    }

    // ---- member self check-in by scanning the activity QR --------------------------------

    @Test
    void selfCheckIn_unauthenticated_returns401() throws Exception {
        mvc.perform(post("/api/activities/" + ACTIVITY_ID + "/check-in")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"abc\"}"))
                .andExpect(status().isUnauthorized());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void selfCheckIn_missingCsrf_returns403() throws Exception {
        mvc.perform(post("/api/activities/" + ACTIVITY_ID + "/check-in")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"abc\"}"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void selfCheckIn_validCode_recordsTheSignedInMember() throws Exception {
        Activity now = sampleActivity();
        now.setStartsAt(Instant.now().truncatedTo(ChronoUnit.SECONDS));
        when(activities.findById(ACTIVITY_ID)).thenReturn(Optional.of(now));
        when(codes.isValid(eq(ACTIVITY_ID), eq("good"), any(Instant.class))).thenReturn(true);
        when(members.findByEmailIgnoreCase("member@athar.cx.sa")).thenReturn(Optional.of(sampleMember()));
        when(members.findByMembershipNumber("ATH-00001001")).thenReturn(Optional.of(sampleMember()));
        when(attendance.countByActivityId(ACTIVITY_ID)).thenReturn(1L);

        mvc.perform(post("/api/activities/" + ACTIVITY_ID + "/check-in")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"good\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.membershipNumber").value("ATH-00001001"))
                .andExpect(jsonPath("$.pointsAwarded").value(20));

        verify(service).recordAttendance(ACTIVITY_ID, "ATH-00001001");
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void selfCheckIn_expiredCode_returns400AndRecordsNothing() throws Exception {
        when(activities.findById(ACTIVITY_ID)).thenReturn(Optional.of(sampleActivity()));
        when(codes.isValid(eq(ACTIVITY_ID), eq("old"), any(Instant.class))).thenReturn(false);

        mvc.perform(post("/api/activities/" + ACTIVITY_ID + "/check-in")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"old\"}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void selfCheckIn_outsideWindow_returns409AndRecordsNothing() throws Exception {
        Activity past = sampleActivity();
        past.setStartsAt(Instant.parse("2020-01-01T10:00:00Z"));
        when(activities.findById(ACTIVITY_ID)).thenReturn(Optional.of(past));
        when(codes.isValid(eq(ACTIVITY_ID), eq("good"), any(Instant.class))).thenReturn(true);

        mvc.perform(post("/api/activities/" + ACTIVITY_ID + "/check-in")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"token\":\"good\"}"))
                .andExpect(status().isConflict());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkInCode_staff_returnsRotatingCode() throws Exception {
        when(activities.findById(ACTIVITY_ID)).thenReturn(Optional.of(sampleActivity()));
        when(codes.current(eq(ACTIVITY_ID), any(Instant.class)))
                .thenReturn(new CheckInCodeService.Code("tok", Instant.now().plusSeconds(20)));

        mvc.perform(get("/api/admin/activities/" + ACTIVITY_ID + "/checkin-code"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").value("tok"));
    }

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void checkInCode_member_returns403() throws Exception {
        mvc.perform(get("/api/admin/activities/" + ACTIVITY_ID + "/checkin-code"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(codes);
    }
}
