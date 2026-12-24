package com.example.housekeeping.auth;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingResponseWrapper;

/** Opt-in, host-controlled fixture. No administrative HTTP routes. */
@Component
@Profile("demo")
class DemoFailures extends OncePerRequestFilter {
    private static final Logger LOG = LoggerFactory.getLogger(DemoFailures.class);
    private final JdbcTemplate database;
    private final DemoSessions sessions;
    private final Path folder;

    DemoFailures(JdbcTemplate database, DemoSessions sessions,
                 @Value("${demo.directory:./data}") String folder) {
        this.database = database;
        this.sessions = sessions;
        this.folder = Path.of(folder);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !("PATCH".equals(request.getMethod()) && request.getRequestURI().matches("/rooms/[^/]+/status"))
                && !("POST".equals(request.getMethod()) && request.getRequestURI().equals("/issues"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (Files.deleteIfExists(folder.resolve("expire-next"))) {
            String header = request.getHeader("Authorization");
            if (header != null && header.startsWith(ApiSecurity.BEARER)) {
                sessions.revoke(header.substring(ApiSecurity.BEARER.length()));
            }
            response.setStatus(401);
        } else if (Files.deleteIfExists(folder.resolve("fail-next"))) {
            response.setStatus(503);
        } else {
            var buffered = new ContentCachingResponseWrapper(response);
            chain.doFilter(request, buffered);
            if (buffered.getStatus() == 200 && Files.deleteIfExists(folder.resolve("lose-next"))) {
                // Transaction has returned. Suppress the receipt to simulate a lost success.
                buffered.resetBuffer();
                buffered.setStatus(503);
            }
            buffered.copyBodyToResponse();
        }
        LOG.info("Demo HTTP {} | status events {} | issues {} | photos {}", response.getStatus(),
                database.queryForObject("select count(*) from room_event", Integer.class),
                database.queryForObject("select count(*) from issue", Integer.class),
                database.queryForObject("select count(photo) from issue", Integer.class));
    }
}
