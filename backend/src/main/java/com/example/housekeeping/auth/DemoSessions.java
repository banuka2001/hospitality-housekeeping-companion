package com.example.housekeeping.auth;

import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Service;

@Service
class DemoSessions {
    private static final Duration LIFETIME = Duration.ofHours(8);
    private final SecureRandom random = new SecureRandom();
    private final Map<String, Session> active = new ConcurrentHashMap<>();
    private final Clock clock;

    DemoSessions(Clock clock) {
        this.clock = clock;
    }

    record Session(StaffIdentity staff, Instant expiresAt) {}

    record LoginResult(String token, StaffIdentity staff, Instant expiresAt) {
        @Override
        public String toString() {
            return "LoginResult[redacted]";
        }
    }

    LoginResult issue(StaffIdentity staff) {
        Instant now = clock.instant();
        active.values().removeIf(session -> !now.isBefore(session.expiresAt()));
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        Session session = new Session(staff, now.plus(LIFETIME));
        active.put(token, session);
        return new LoginResult(token, staff, session.expiresAt());
    }

    Optional<StaffIdentity> resolve(String token) {
        return Optional.ofNullable(active.get(token))
                .filter(session -> clock.instant().isBefore(session.expiresAt()))
                .map(Session::staff);
    }

    void revoke(String token) {
        active.remove(token);
    }
}
