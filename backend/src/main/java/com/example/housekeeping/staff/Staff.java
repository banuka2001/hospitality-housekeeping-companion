package com.example.housekeeping.staff;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import org.springframework.security.crypto.password.PasswordEncoder;

@Entity
public class Staff {
    public enum Role { STAFF, INSPECTOR }

    @Enumerated(EnumType.STRING)
    @Column(name = "staff_role", nullable = false)
    private Role role;

    @Id
    @Column(length = 32)
    private String id;

    @Column(nullable = false, unique = true, length = 64)
    private String username;

    @Column(name = "password_hash", nullable = false, length = 100)
    private String passwordHash;

    protected Staff() {
        // JPA creates an empty instance before populating its fields.
    }

    Staff(String id, String username, String passwordHash) {
        this(id, username, passwordHash, Role.STAFF);
    }

    Staff(String id, String username, String passwordHash, Role role) {
        this.role = role;
        this.id = id;
        this.username = username;
        this.passwordHash = passwordHash;
    }

    public Role getRole() {
        return role;
    }

    public String getId() {
        return id;
    }

    public String getUsername() {
        return username;
    }

    public boolean matchesPassword(CharSequence candidate, PasswordEncoder encoder) {
        return encoder.matches(candidate, passwordHash);
    }
}
