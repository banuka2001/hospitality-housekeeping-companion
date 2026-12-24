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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:authtest")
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
        String first = login("fern", "FernDemo-01", "staff-001");
        String second = login("sage", "SageDemo-02", "staff-002");
        http.perform(get("/me").param("staffId", "staff-002").header("Authorization", "Bearer " + first))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.staffId").value("staff-001"))
                .andExpect(jsonPath("$.username").value("fern"))
                .andExpect(jsonPath("$.token").doesNotExist());
        http.perform(get("/me").header("Authorization", "Bearer " + second))
                .andExpect(status().isOk()).andExpect(jsonPath("$.staffId").value("staff-002"));
    }

    @Test
    void rejectsWrongOrUnknownCredentialsWithoutRevealingTheReason() throws Exception {
        for (String username : new String[]{"fern", "unknown"}) {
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
        String first = login("fern", "FernDemo-01", "staff-001");
        String other = login("fern", "FernDemo-01", "staff-001");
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
        var issued = sessions.issue(new StaffIdentity("staff-001", "fern"));
        assertThat(sessions.resolve(issued.token())).isPresent();
        when(clock.instant()).thenReturn(issued.expiresAt());
        assertThat(sessions.resolve(issued.token())).isEmpty();
    }
}
