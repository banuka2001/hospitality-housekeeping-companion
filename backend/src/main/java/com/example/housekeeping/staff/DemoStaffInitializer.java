package com.example.housekeeping.staff;

import java.util.List;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@org.springframework.core.annotation.Order(1)
class DemoStaffInitializer implements ApplicationRunner {
    // Intentionally public, fictional credentials for this local demo only.
    static final String DEMO_PASSWORD = "Test@123";
    private final StaffRepository staff;
    private final PasswordEncoder encoder;

    DemoStaffInitializer(StaffRepository staff, PasswordEncoder encoder) {
        this.staff = staff;
        this.encoder = encoder;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        List<String> resetValues = args.getOptionValues("reset-demo-staff");
        if (resetValues != null && !resetValues.isEmpty()) {
            throw new IllegalArgumentException("Use --reset-demo-staff without a value");
        }
        boolean seedAll = resetValues != null || staff.count() == 0;
        // Add the inspector to an older demo without overwriting existing accounts.
        if (seedAll || (!staff.existsById("staff-003") && staff.findByUsername("inspector-01").isEmpty())) {
            staff.save(new Staff("staff-003", "inspector-01", encoder.encode(DEMO_PASSWORD), Staff.Role.INSPECTOR));
        }
        if (!seedAll) {
            return;
        }

        staff.saveAll(List.of(
                new Staff("staff-001", "staff-01", encoder.encode(DEMO_PASSWORD)),
                new Staff("staff-002", "staff-02", encoder.encode(DEMO_PASSWORD))
        ));
    }
}
