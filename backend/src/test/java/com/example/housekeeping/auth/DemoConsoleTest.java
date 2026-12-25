package com.example.housekeeping.auth;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import static org.assertj.core.api.Assertions.assertThat;

// MockMvc does not dispatch to the separate H2 servlet.
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = "spring.datasource.url=jdbc:h2:mem:console")
class DemoConsoleTest {
    @LocalServerPort int port;

    @Test
    void servesTheDatabaseLoginWithoutOpeningTheMobileApi() throws Exception {
        URI root = URI.create("http://127.0.0.1:" + port);
        var client = HttpClient.newBuilder().followRedirects(HttpClient.Redirect.NORMAL).build();
        var console = client.send(HttpRequest.newBuilder(root.resolve("/h2-console/")).build(),
                HttpResponse.BodyHandlers.ofString());
        assertThat(console.statusCode()).isEqualTo(200);
        assertThat(console.headers().firstValue("X-Frame-Options")).contains("SAMEORIGIN");
        assertThat(console.body()).contains("login");

        var rooms = client.send(HttpRequest.newBuilder(root.resolve("/me/rooms")).build(),
                HttpResponse.BodyHandlers.discarding());
        assertThat(rooms.statusCode()).isEqualTo(401);
        assertThat(rooms.headers().firstValue("X-Frame-Options")).contains("DENY");
    }
}
