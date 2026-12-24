package com.example.housekeeping.room;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class IssueTest {
    Issue report(String notes, byte[] photo) {
        return new Issue("report", "r1", 0, Issue.Category.PLUMBING, notes,
                photo == null ? null : "image/png", photo);
    }

    @Test
    void textOnlyAndLimits() {
        assertEquals("Drip", report(" Drip ", null).notes());
        assertThrows(IllegalArgumentException.class, () -> report("  ", null));
        assertThrows(IllegalArgumentException.class, () -> report("x".repeat(301), null));
        assertThrows(IllegalArgumentException.class, () -> report("Drip", new byte[10]));
        assertThrows(IllegalArgumentException.class, () -> report("Drip", new byte[5242881]));
    }
}
