package com.example.housekeeping.room;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@Order(3)
class InspectionFixture implements ApplicationRunner {
    private final Assignments assignments;

    InspectionFixture(Assignments assignments) {
        this.assignments = assignments;
    }

    @Transactional
    public void run(ApplicationArguments args) {
        var values = args.getOptionValues("inspect-room");
        if (values == null) return;
        if (values.size() != 1) throw new IllegalArgumentException("Specify one --inspect-room=r3");
        Room room = assignments.findById(values.getFirst()).orElseThrow().room();
        room.transition(Room.Status.INSPECTED, true);
        assignments.flush();
    }
}
