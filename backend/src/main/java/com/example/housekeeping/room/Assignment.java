package com.example.housekeeping.room;

import com.example.housekeeping.staff.Staff;
import jakarta.persistence.*;

@Entity
class Assignment {
    enum Priority { HIGH, NORMAL }

    @Id
    private String roomId;
    @MapsId
    @OneToOne(optional = false)
    @JoinColumn(name = "room_id")
    private Room room;
    @ManyToOne(optional = false)
    @JoinColumn(name = "staff_id")
    private Staff staff;
    @Enumerated(EnumType.STRING)
    private Priority priority;

    protected Assignment() {}

    Assignment(Room room, Staff staff, Priority priority) {
        this.room = room;
        this.staff = staff;
        this.priority = priority;
    }

    Room room() { return room; }
    Priority priority() { return priority; }
}
