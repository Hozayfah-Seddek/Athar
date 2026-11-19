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
import sa.cx.athar.repository.ActivityRepository;
import sa.cx.athar.repository.MemberRepository;
import sa.cx.athar.service.ActivityService;

import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(ActivityController.class)
@Import({SecurityConfig.class, ApiExceptionHandler.class})
class ActivityControllerTest {

    private static final String VALID_ACTIVITY_JSON = """
            {
              "titleAr": "ورشة تجربة العميل",
              "type": "WORKSHOP",
              "startsAt": "2026-07-01T16:00:00Z",
              "points": 20
            }
            """;

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private ActivityRepository activities;
    @MockitoBean
    private ActivityService service;
    @MockitoBean
    private MemberRepository members;

    private static Activity sampleActivity() {
        Activity a = new Activity();
        a.setId(5L);
        a.setTitleAr("ورشة تجربة العميل");
        a.setType(Activity.Type.WORKSHOP);
        a.setStartsAt(Instant.parse("2026-07-01T16:00:00Z"));
        a.setPoints(20);
        return a;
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
        assertThat(dto.startsAt()).isEqualTo(Instant.parse("2026-07-01T16:00:00Z"));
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
                                  "startsAt": "2026-07-01T16:00:00Z",
                                  "points": -1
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

    @Test
    @WithMockUser(username = "member@athar.cx.sa", roles = "MEMBER")
    void checkIn_memberRole_returns403() throws Exception {
        mvc.perform(post("/api/admin/activities/5/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"membershipNumber\":\"ATH-00001001\"}"))
                .andExpect(status().isForbidden());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkIn_staffRoleWithCsrf_returns204() throws Exception {
        mvc.perform(post("/api/admin/activities/5/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"membershipNumber\":\"ATH-00001001\"}"))
                .andExpect(status().isNoContent());

        verify(service).recordAttendance(5L, "ATH-00001001");
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkIn_blankMembershipNumber_returns400() throws Exception {
        mvc.perform(post("/api/admin/activities/5/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"membershipNumber\":\"  \"}"))
                .andExpect(status().isBadRequest());

        verifyNoInteractions(service);
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkIn_unknownActivityOrMember_returns404() throws Exception {
        doThrow(new NoSuchElementException())
                .when(service).recordAttendance(999L, "ATH-00001001");

        mvc.perform(post("/api/admin/activities/999/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"membershipNumber\":\"ATH-00001001\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    @WithMockUser(username = "staff@athar.cx.sa", roles = "STAFF")
    void checkIn_alreadyRecordedOrInactive_returns409() throws Exception {
        doThrow(new IllegalStateException("Already checked in"))
                .when(service).recordAttendance(5L, "ATH-00001001");

        mvc.perform(post("/api/admin/activities/5/attendance")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"membershipNumber\":\"ATH-00001001\"}"))
                .andExpect(status().isConflict());
    }
}
