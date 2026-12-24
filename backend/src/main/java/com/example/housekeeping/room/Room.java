package com.example.housekeeping.room;

import java.time.Instant;

import jakarta.persistence.*;

@Entity
class Room {
    enum Status { PENDING, CLEANING, READY, INSPECTED }

    @Id
    private String id;
    private String roomNumber;
    @Enumerated(EnumType.STRING)
    private Status status;
    private Instant updatedAt;
    @Version
    private Long version;

    protected Room() {}

    Room(String id, String roomNumber, Status status, Instant updatedAt) {
        this.id = id;
        this.roomNumber = roomNumber;
        this.status = status;
        this.updatedAt = updatedAt;
    }

    void transition(Status target, boolean inspectionFixture) {
        Status allowed = switch (status) {
            case PENDING -> Status.CLEANING;
            case CLEANING -> Status.READY;
            case READY -> Status.INSPECTED;
            case INSPECTED -> null;
        };
        if (target == null || target != allowed || inspectionFixture != (target == Status.INSPECTED)) {
            throw new IllegalArgumentException("INVALID_TRANSITION");
        }
        status = target;
        updatedAt = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MILLIS);
    }

    String id() { return id; }
    String number() { return roomNumber; }
    Status status() { return status; }
    Instant updatedAt() { return updatedAt; }
    long version() { return version; }
}
