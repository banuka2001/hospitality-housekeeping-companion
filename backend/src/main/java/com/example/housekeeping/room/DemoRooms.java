package com.example.housekeeping.room;

import java.time.Instant;

import com.example.housekeeping.staff.StaffRepository;
import jakarta.persistence.EntityManager;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import static com.example.housekeeping.room.Assignment.Priority.*;
import static com.example.housekeeping.room.Room.Status.*;

@Component
@Order(2)
class DemoRooms implements ApplicationRunner {
    private final EntityManager entities;
    private final StaffRepository staff;

    DemoRooms(EntityManager entities, StaffRepository staff) {
        this.entities = entities;
        this.staff = staff;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (args.containsOption("reset-demo-rooms")) {
            entities.createNativeQuery("delete from issue").executeUpdate();
            entities.createNativeQuery("delete from room_event").executeUpdate();
            entities.createQuery("delete from Assignment").executeUpdate();
            entities.createQuery("delete from Room").executeUpdate();
        } else if (entities.createQuery("select count(r) from Room r", Long.class).getSingleResult() > 0) {
            return;
        }
        seed("r1", "204", "staff-001", HIGH, PENDING, "08:00");
        seed("r2", "201", "staff-001", NORMAL, CLEANING, "08:15");
        seed("r3", "208", "staff-001", NORMAL, READY, "08:30");
        seed("r4", "305", "staff-002", NORMAL, INSPECTED, "08:45");
        seed("r5", "309", "staff-002", HIGH, PENDING, "09:00");
    }

    private void seed(String id, String number, String staffId, Assignment.Priority priority,
                      Room.Status status, String time) {
        Room room = new Room(id, number, status, Instant.parse("2026-12-24T" + time + ":00Z"));
        entities.persist(room);
        entities.persist(new Assignment(room, staff.getReferenceById(staffId), priority));
    }
}
