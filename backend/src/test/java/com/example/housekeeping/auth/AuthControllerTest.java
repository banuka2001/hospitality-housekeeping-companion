package com.example.housekeeping.auth;

import java.time.Clock;
import java.time.Instant;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.unauthenticated;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:authtest",
        "demo.directory=target/test-markers/${random.uuid}"})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class AuthControllerTest {
    @Autowired MockMvc http;
    @Autowired ObjectMapper json;

    private String login(String username, String password, String id) throws Exception {
        var response = http.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsBytes(new AuthController.Credentials(username, password))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.staff.staffId").value(id))
                .andExpect(jsonPath("$.staff.username").value(username))
                .andExpect(jsonPath("$.staff.passwordHash").doesNotExist())
                .andExpect(jsonPath("$.expiresAt").isNotEmpty())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(header().doesNotExist("Set-Cookie"))
                .andReturn().getResponse();
        return json.readTree(response.getContentAsByteArray()).get("token").asText();
    }

    @Test
    void bearerDeterminesStaffEvenWhenClientSuppliesAnotherId() throws Exception {
        String first = login("staff-01", "Test@123", "staff-001");
        String second = login("staff-02", "Test@123", "staff-002");
        http.perform(get("/me").param("staffId", "staff-002").header("Authorization", "Bearer " + first))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.staffId").value("staff-001"))
                .andExpect(jsonPath("$.username").value("staff-01"))
                .andExpect(jsonPath("$.token").doesNotExist());
        http.perform(get("/me").header("Authorization", "Bearer " + second))
                .andExpect(status().isOk()).andExpect(jsonPath("$.staffId").value("staff-002"));
    }

    @Test
    void rejectsWrongOrUnknownCredentialsWithoutRevealingTheReason() throws Exception {
        for (String username : new String[]{"staff-01", "unknown"}) {
            http.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                            .content(json.writeValueAsBytes(new AuthController.Credentials(username, "invalid"))))
                    .andExpect(status().isUnauthorized()).andExpect(content().string(""));
        }
        http.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void requiresBearerAndProtectsNewPathsByDefault() throws Exception {
        http.perform(get("/me")).andExpect(status().isUnauthorized()).andExpect(unauthenticated());
        http.perform(get("/me").header("Authorization", "Bearer invalid"))
                .andExpect(status().isUnauthorized()).andExpect(unauthenticated());
        http.perform(get("/future")).andExpect(status().isUnauthorized());
    }

    @Test
    void logoutRevokesOnlyThePresentedToken() throws Exception {
        String first = login("staff-01", "Test@123", "staff-001");
        String other = login("staff-01", "Test@123", "staff-001");
        http.perform(post("/auth/logout")).andExpect(status().isUnauthorized());
        http.perform(post("/auth/logout").header("Authorization", "Bearer " + first))
                .andExpect(status().isNoContent());
        http.perform(get("/me").header("Authorization", "Bearer " + first))
                .andExpect(status().isUnauthorized());
        http.perform(get("/me").header("Authorization", "Bearer " + other))
                .andExpect(status().isOk()).andExpect(jsonPath("$.staffId").value("staff-001"));
    }

    @Test
    void expiresAtTheSessionDeadline() {
        Clock clock = mock(Clock.class);
        when(clock.instant()).thenReturn(Instant.EPOCH);
        var sessions = new DemoSessions(clock);
        var issued = sessions.issue(new StaffIdentity("staff-001", "staff-01"));
        assertThat(sessions.resolve(issued.token())).isPresent();
        when(clock.instant()).thenReturn(issued.expiresAt());
        assertThat(sessions.resolve(issued.token())).isEmpty();
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void inspectorCanOnlyApproveReadyRoomsAndReplayTheSameAction() throws Exception {
        String inspector = "Bearer " + login("inspector-01", "Test@123", "staff-003");
        String housekeeper = "Bearer " + login("staff-01", "Test@123", "staff-001");
        http.perform(get("/me").header("Authorization", inspector))
                .andExpect(jsonPath("$.role").value("INSPECTOR"));
        http.perform(get("/me/rooms").header("Authorization", inspector))
                .andExpect(jsonPath("$[*].id").value(org.hamcrest.Matchers.contains("r3", "r4")))
                .andExpect(jsonPath("$[0].staffId").doesNotExist());
        http.perform(get("/rooms/r1").header("Authorization", inspector)).andExpect(status().isNotFound());
        http.perform(multipart("/issues").header("Authorization", inspector)
                .param("roomId", "r3").param("notes", "Test").param("category", "OTHER")
                .param("expectedVersion", "0").param("actionId", "report")).andExpect(status().isForbidden());

        String inspect = """
                {"status":"INSPECTED","expectedVersion":0,"actionId":"approve"}
                """;
        http.perform(patch("/rooms/r2/status").header("Authorization", inspector)
                .contentType(MediaType.APPLICATION_JSON).content(inspect.replace("INSPECTED", "READY")))
                .andExpect(status().isNotFound());
        http.perform(patch("/rooms/r3/status").header("Authorization", housekeeper)
                .contentType(MediaType.APPLICATION_JSON).content(inspect)).andExpect(status().isBadRequest());
        for (int i = 0; i < 2; i++) {
            http.perform(patch("/rooms/r3/status").header("Authorization", inspector)
                    .contentType(MediaType.APPLICATION_JSON).content(inspect))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1))
                    .andExpect(jsonPath("$.status").value("INSPECTED"));
        }
        http.perform(patch("/rooms/r3/status").header("Authorization", inspector)
                .contentType(MediaType.APPLICATION_JSON).content(inspect.replace("approve", "other")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STALE_VERSION"));
        http.perform(get("/rooms/r3").header("Authorization", housekeeper))
                .andExpect(jsonPath("$.status").value("INSPECTED")).andExpect(jsonPath("$.version").value(1));
    }
}
