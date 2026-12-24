package com.example.housekeeping.auth;

import java.security.Principal;
import com.fasterxml.jackson.annotation.JsonIgnore;

public record StaffIdentity(String staffId, String username) implements Principal {
    @Override
    @JsonIgnore
    public String getName() {
        return staffId;
    }
}
