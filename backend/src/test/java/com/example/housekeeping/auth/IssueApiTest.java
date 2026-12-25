package com.example.housekeeping.auth;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:authtest",
        "demo.directory=target/test-markers/${random.uuid}"})
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Transactional
class IssueApiTest {
    @Autowired MockMvc http;
    @Autowired DemoSessions sessions;
    @Autowired JdbcTemplate db;

    private MockMultipartHttpServletRequestBuilder request(String room, String id, String notes, String category) {
        var request = multipart("/issues");
        request.header("Authorization", "Bearer " + sessions.issue(new StaffIdentity("staff-001", "staff-01")).token())
                .param("roomId", room).param("expectedVersion", "0").param("actionId", id)
                .param("category", category).param("notes", notes);
        return request;
    }

    @Test
    void checksIdentityOwnershipAndInput() throws Exception {
        http.perform(multipart("/issues")).andExpect(status().isUnauthorized());
        http.perform(request("r5", "a", "Leak", "OTHER")).andExpect(status().isNotFound());
        http.perform(request("r1", "a", " ", "OTHER")).andExpect(status().isBadRequest());
        http.perform(request("r1", "a", "Leak", "INVALID")).andExpect(status().isBadRequest());
        http.perform(request("r1", "a", "Leak", "OTHER").file(
                new MockMultipartFile("photo", "x.png", "image/png", new byte[4]))).andExpect(status().isBadRequest());
        assertEquals(0, db.queryForObject("select count(*) from issue", Integer.class));
    }

    @Test
    void replaysOriginalReferenceWithoutChangingStatusOrStoringAnotherPhoto() throws Exception {
        var bytes = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(2, 2, BufferedImage.TYPE_INT_RGB), "png", bytes);
        var file = new MockMultipartFile("photo", "sample.png", "image/png", bytes.toByteArray());
        http.perform(request("r1", "a", "Lamp", "ELECTRICAL")).andExpect(status().isOk());
        var first = http.perform(request("r1", "b", "Leak", "PLUMBING").file(file))
                .andExpect(status().isOk()).andExpect(jsonPath("$.reference").isString())
                .andReturn().getResponse().getContentAsString();
        http.perform(request("r1", "b", "Leak", "PLUMBING").file(file)).andExpect(content().string(first));
        http.perform(request("r1", "b", "Leak", "PLUMBING")).andExpect(status().isConflict());
        http.perform(request("r1", "a", "Changed", "ELECTRICAL")).andExpect(status().isConflict());
        assertEquals(2, db.queryForObject("select count(*) from issue", Integer.class));
        assertEquals(1, db.queryForObject("select count(photo) from issue", Integer.class));
        assertEquals(0, db.queryForObject("select version from room where id='r1'", Integer.class));
    }

    @Test
    void reportsCheckVersionAndShareActionIdsWithStatusUpdates() throws Exception {
        var bearer = "Bearer " + sessions.issue(new StaffIdentity("staff-001", "staff-01")).token();
        http.perform(request("r1", "report", "Lamp", "ELECTRICAL")).andExpect(status().isOk());
        for (String id : new String[] { "report", "start" }) {
            http.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch("/rooms/r1/status")
                    .header("Authorization", bearer).contentType("application/json")
                    .content("""
                        {"actionId":"%s","status":"CLEANING","expectedVersion":0}
                        """.formatted(id)))
                    .andExpect(id.equals("report") ? status().isConflict() : status().isOk());
        }
        http.perform(request("r1", "start", "Lamp", "ELECTRICAL"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ACTION_ID_REUSED"));
        http.perform(request("r1", "stale", "Lamp", "ELECTRICAL"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("STALE_VERSION"));
        http.perform(request("r1", "report", "Lamp", "ELECTRICAL")).andExpect(status().isOk());
        assertEquals(1, db.queryForObject("select count(*) from issue", Integer.class));
    }
}
