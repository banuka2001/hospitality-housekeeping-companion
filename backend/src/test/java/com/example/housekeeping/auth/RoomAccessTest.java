package com.example.housekeeping.auth;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:authtest",
        "demo.directory=target/test-markers/${random.uuid}"})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class RoomAccessTest {
    @Autowired MockMvc http;
    @Autowired DemoSessions sessions;

    @Test
    void scopesBothListsAndRechecksOwnershipOnEveryDetail() throws Exception {
        String a = "Bearer " + sessions.issue(new StaffIdentity("staff-001", "staff-01")).token();
        String b = "Bearer " + sessions.issue(new StaffIdentity("staff-002", "staff-02")).token();
        http.perform(get("/me/rooms").param("staffId", "staff-002").header("Authorization", a))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id").value(org.hamcrest.Matchers.contains("r1", "r2", "r3")))
                .andExpect(jsonPath("$[0].staff").doesNotExist());
        http.perform(get("/me/rooms").header("Authorization", b))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id").value(org.hamcrest.Matchers.contains("r5", "r4")));
        http.perform(get("/rooms/r1").header("Authorization", a))
                .andExpect(status().isOk())
                .andExpect(content().json("""
                        {"id":"r1","number":"204","priority":"HIGH","status":"PENDING",
                         "updatedAt":"2026-12-24T08:00:00Z","version":0}
                        """, org.springframework.test.json.JsonCompareMode.STRICT));
        http.perform(get("/rooms/r4").header("Authorization", b))
                .andExpect(status().isOk()).andExpect(jsonPath("$.number").value("305"));
        for (String id : new String[]{"r1", "unknown"}) {
            http.perform(get("/rooms/{id}", id).header("Authorization", b))
                    .andExpect(status().isNotFound()).andExpect(content().string(""));
        }
        http.perform(get("/rooms/r5").header("Authorization", a)).andExpect(status().isNotFound());
    }

    @Test
    void requiresValidSessionForBothReads() throws Exception {
        for (String path : new String[]{"/me/rooms", "/rooms/r1"}) {
            http.perform(get(path)).andExpect(status().isUnauthorized());
            http.perform(get(path).header("Authorization", "Bearer invalid")).andExpect(status().isUnauthorized());
        }
    }

    private org.springframework.test.web.servlet.ResultActions change(String actor, String id, String payload)
            throws Exception {
        String token = sessions.issue(new StaffIdentity(actor, "fixture")).token();
        return http.perform(patch("/rooms/{id}/status", id).header("Authorization", "Bearer " + token)
                .contentType("application/json").content(payload));
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void checksActorAndValidatesBeforeChangingState() throws Exception {
        String start = """
                {"status":"CLEANING","actionId":"first","expectedVersion":0}
                """;
        http.perform(patch("/rooms/r1/status")).andExpect(status().isUnauthorized());
        change("staff-002", "r1", start).andExpect(status().isNotFound());
        change("staff-001", "r1", "{}").andExpect(status().isBadRequest());
        change("staff-002", "r3", start).andExpect(status().isNotFound());
        change("staff-001", "r3", start.replace("CLEANING", "INSPECTED"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_TRANSITION"));
        change("staff-001", "r1", start).andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(1)).andExpect(jsonPath("$.status").value("CLEANING"));
    }

    @Test
    @org.springframework.transaction.annotation.Transactional
    void staleActionCannotAdvanceEvenWhenNextStepIsAllowed() throws Exception {
        String start = """
                {"status":"CLEANING","actionId":"start","expectedVersion":0}
                """;
        change("staff-001", "r1", start).andExpect(status().isOk());
        change("staff-001", "r1", start.replace("start", "end").replace("CLEANING", "READY"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STALE_VERSION"));
        String token = sessions.issue(new StaffIdentity("staff-001", "staff-01")).token();
        http.perform(get("/rooms/r1").header("Authorization", "Bearer " + token))
                .andExpect(jsonPath("$.status").value("CLEANING")).andExpect(jsonPath("$.version").value(1));
    }
}
