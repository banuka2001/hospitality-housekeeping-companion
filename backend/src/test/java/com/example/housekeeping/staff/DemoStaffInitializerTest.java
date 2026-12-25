package com.example.housekeeping.staff;

import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:stafftest")
@Transactional
class DemoStaffInitializerTest {
    @Autowired StaffRepository staff;
    @Autowired DemoStaffInitializer initializer;
    @Autowired PasswordEncoder encoder;
    @Autowired EntityManager entities;
    @Autowired JdbcTemplate database;

    @Test
    void seedsDistinctStaffWithBcryptCredentials() {
        assertDemoAccounts();
        assertThat(staff.findByUsername("unknown")).isEmpty();
        int hashedRows = database.queryForObject(
                "SELECT COUNT(*) FROM staff WHERE password_hash LIKE '$2%'",
                Integer.class);
        assertThat(hashedRows).isEqualTo(3);
    }

    @Test
    void rejectsAnAmbiguousResetFlag() {
        assertThatThrownBy(() -> initializer.run(new DefaultApplicationArguments("--reset-demo-staff=false")))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void ordinaryStartupPreservesChangesAndExplicitResetRestoresAllAccounts() {
        staff.save(new Staff("staff-001", "renamed", encoder.encode("temporary")));
        database.update("DELETE FROM assignment WHERE staff_id = ?", "staff-002");
        staff.deleteById("staff-002");
        staff.deleteById("staff-003");
        reloadFromDatabase();

        initializer.run(new DefaultApplicationArguments());
        reloadFromDatabase();
        assertThat(staff.count()).isEqualTo(2);
        assertThat(staff.findByUsername("inspector").orElseThrow().getRole()).isEqualTo(Staff.Role.INSPECTOR);
        Staff renamed = staff.findByUsername("renamed").orElseThrow();
        assertThat(renamed.getId()).isEqualTo("staff-001");
        assertThat(renamed.matchesPassword("temporary", encoder)).isTrue();

        for (int reset = 0; reset < 2; reset++) {
            initializer.run(new DefaultApplicationArguments("--reset-demo-staff"));
            reloadFromDatabase();
            assertDemoAccounts();
        }
    }

    private void reloadFromDatabase() {
        entities.flush();
        entities.clear();
    }

    private void assertDemoAccounts() {
        assertThat(staff.count()).isEqualTo(3);
        Staff fern = staff.findByUsername("fern").orElseThrow();
        Staff sage = staff.findByUsername("sage").orElseThrow();
        assertThat(fern.getId()).isEqualTo("staff-001");
        assertThat(sage.getId()).isEqualTo("staff-002");
        assertThat(fern.matchesPassword("FernDemo-01", encoder)).isTrue();
        assertThat(sage.matchesPassword("SageDemo-02", encoder)).isTrue();
        assertThat(fern.matchesPassword("SageDemo-02", encoder)).isFalse();
        assertThat(sage.matchesPassword("FernDemo-01", encoder)).isFalse();
    }
}
