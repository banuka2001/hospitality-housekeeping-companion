package com.example.housekeeping.auth;

import com.example.housekeeping.staff.StaffRepository;
import java.nio.charset.StandardCharsets;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

@RestController
class AuthController {
    private final StaffRepository staff;
    private final PasswordEncoder encoder;
    private final DemoSessions sessions;

    AuthController(StaffRepository staff, PasswordEncoder encoder, DemoSessions sessions) {
        this.staff = staff;
        this.encoder = encoder;
        this.sessions = sessions;
    }

    record Credentials(String username, String password) {
        @Override
        public String toString() {
            return "Credentials[redacted]";
        }
    }

    @PostMapping("/auth/login")
    ResponseEntity<DemoSessions.LoginResult> login(@RequestBody Credentials input) {
        if (input.username() == null || input.username().isBlank()
                || input.password() == null || input.password().isBlank()
                || input.password().getBytes(StandardCharsets.UTF_8).length > 72) {
            return ResponseEntity.badRequest().build();
        }
        return staff.findByUsername(input.username().strip())
                .filter(account -> account.matchesPassword(input.password(), encoder))
                .map(account -> new StaffIdentity(account.getId(), account.getUsername(), account.getRole()))
                .map(sessions::issue)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.status(401).build());
    }

    @GetMapping("/me")
    StaffIdentity me(@AuthenticationPrincipal StaffIdentity identity) {
        return identity;
    }

    @PostMapping("/auth/logout")
    ResponseEntity<Void> logout(@RequestHeader(HttpHeaders.AUTHORIZATION) String authorization) {
        // The filter has already authenticated this exact header.
        sessions.revoke(authorization.substring(ApiSecurity.BEARER.length()));
        return ResponseEntity.noContent().build();
    }
}
