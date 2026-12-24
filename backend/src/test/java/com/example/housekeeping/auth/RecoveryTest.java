package com.example.housekeeping.auth;

import java.nio.file.Files;
import java.nio.file.Path;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ActiveProfiles("demo")
@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:recovery")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
class RecoveryTest {
    @TempDir static Path directory;
    @Autowired MockMvc http;
    @Autowired DemoSessions sessions;
    @Autowired JdbcTemplate db;

    @DynamicPropertySource
    static void configure(DynamicPropertyRegistry properties) {
        properties.add("demo.directory", () -> directory.toString());
    }

    private ResultActions clean(String bearer, String id) throws Exception {
        return http.perform(patch("/rooms/r1/status").header("Authorization", bearer)
                .contentType("application/json").content("""
                    {"actionId":"%s","status":"CLEANING","expectedVersion":0}
                    """.formatted(id)));
    }

    @Test
    void retryAfterLostSuccessReplaysButDifferentStaleActionStops() throws Exception {
        var actor = "Bearer " + sessions.issue(new StaffIdentity("staff-001", "fern")).token();
        Files.createFile(directory.resolve("lose-next"));
        clean(actor, "saved").andExpect(status().isServiceUnavailable()).andExpect(content().string(""));
        assertEquals(1, db.queryForObject("select count(*) from room_event", Integer.class));
        clean(actor, "saved").andExpect(status().isOk()).andExpect(jsonPath("$.version").value(1));
        clean(actor, "other").andExpect(status().isConflict());
        assertEquals(1, db.queryForObject("select count(*) from room_event", Integer.class));
    }
}
