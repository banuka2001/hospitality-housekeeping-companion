package com.example.housekeeping.auth;

import java.security.Principal;
import com.example.housekeeping.staff.Staff.Role;
import com.fasterxml.jackson.annotation.JsonIgnore;

public record StaffIdentity(String staffId, String username, Role role) implements Principal {
    public StaffIdentity(String staffId, String username) {
        this(staffId, username, Role.STAFF);
    }

    public boolean canInspect() {
        return role == Role.INSPECTOR;
    }

    @Override
    @JsonIgnore
    public String getName() {
        return staffId;
    }
}
