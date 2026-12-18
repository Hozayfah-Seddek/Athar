package sa.cx.athar.controller;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "spring.flyway.enabled=false",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.datasource.url=jdbc:h2:mem:athar_demo_test;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1",
        "spring.datasource.driver-class-name=org.h2.Driver",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "athar.ai.enabled=false"
})
@AutoConfigureMockMvc
class DemoHelperControllerTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private JdbcTemplate jdbc;

    @BeforeEach
    void ensureH2MemberProfileTable() {
        jdbc.execute("""
                CREATE TABLE IF NOT EXISTS member_profile (
                    member_id UUID PRIMARY KEY,
                    bio_ar VARCHAR(1000),
                    specialties TEXT ARRAY,
                    show_in_directory BOOLEAN NOT NULL DEFAULT FALSE,
                    is_speaker_available BOOLEAN NOT NULL DEFAULT FALSE,
                    updated_at TIMESTAMP WITH TIME ZONE
                )""");
    }

    @Test
    void demoWorkflow_seedsImpersonatesAndGeneratesCheckInLink() throws Exception {
        mvc.perform(get("/api/public/demo/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true));

        mvc.perform(post("/api/public/demo/seed").with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.liveActivityId").isNotEmpty());

        MockHttpSession session = new MockHttpSession();
        mvc.perform(post("/api/public/demo/impersonate")
                        .session(session)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"persona\":\"STAFF\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.authenticated").value(true))
                .andExpect(jsonPath("$.username").value("staff@athar.cx.sa"));

        mvc.perform(get("/api/admin/kpis").session(session))
                .andExpect(status().isOk());

        mvc.perform(post("/api/public/demo/impersonate")
                        .session(session)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"persona\":\"PENDING_PAYMENT\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("fahad@athar.cx.sa"))
                .andExpect(jsonPath("$.memberStatus").value("PENDING_PAYMENT"));

        mvc.perform(post("/api/public/demo/impersonate")
                        .session(session)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"persona\":\"ACTIVE_MEMBER\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("member@athar.cx.sa"))
                .andExpect(jsonPath("$.memberStatus").value("ACTIVE"));

        mvc.perform(get("/api/member/services/catalog").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(5));

        mvc.perform(post("/api/public/demo/checkin-link")
                        .session(session)
                        .with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.activityId").isNotEmpty())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }
}
